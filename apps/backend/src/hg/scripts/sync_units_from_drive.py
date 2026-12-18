"""Bulk import de Learning Units desde Google Drive → R2 → DB (TASK lu-refine-A-11).

Jorge Araya publica units en un folder raíz de Drive; cada sub-folder de unidad
trae 1-2 videos MP4 y un **``unit.json``** (fuente de verdad del contenido; mismo
formato que ``HG-P1-L1-001.json``). Fallback legacy: si el folder no tiene
``unit.json`` se usa el JSON embebido en un Google Doc. Este script recorre
esos sub-folders, sube los MP4 a R2, arma los video_blocks apuntando a las URLs
de R2 y hace upsert de cada unit en la DB (idempotente por slug, vía
:func:`hg.modules.learning_units.services.upsert_unit_from_dict`).

Dos modos de entrada:

- **Drive API** (default): lista y descarga desde Drive. Requiere
  ``GOOGLE_APPLICATION_CREDENTIALS`` (service account con scope
  ``drive.readonly``).
- **Carpeta local** (``--local-folder DIR --skip-drive-download``): lee
  sub-folders ya sincronizados a disco (ej. con ``rclone``, ver el doc
  ``docs/learning-units/bulk-import-from-drive.md``). No necesita credenciales
  de Drive.

En ambos modos, subir los MP4 a R2 requiere credenciales R2 (``r2_*`` en el
config). Sin ellas, ``hg.core.storage.upload_file`` opera en modo dry-run
(devuelve la URL pública esperada sin subir) — útil para probar el flujo, pero
los videos no van a reproducir hasta que se suban de verdad.

Uso::

    # Drive API, importa las 16 units:
    python -m hg.scripts.sync_units_from_drive --root-folder-id 1JeGr5jYk...

    # Sin ejecutar (lista lo que haría, no toca R2 ni DB):
    python -m hg.scripts.sync_units_from_drive --dry-run

    # Sólo un sub-folder:
    python -m hg.scripts.sync_units_from_drive --only CP-L1-P1-001

    # Desde una copia local (rclone), sin Google Drive API:
    python -m hg.scripts.sync_units_from_drive \\
        --local-folder "HG/1.Product/5. Videos Final Version" --skip-drive-download

Idempotente: correrlo dos veces no duplica units (upsert por slug).
"""
from __future__ import annotations

import argparse
import json
import logging
import re
import tempfile
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter, ValidationError

from hg.core.storage import r2_configured, upload_file
from hg.db import SessionLocal
from hg.modules.learning_units.schemas import ChecklistItem, HeroStat
from hg.modules.learning_units.services import (
    UnitDictError,
    check_block_types,
    sanitize_presentation,
    try_publish,
    update_unit_in_place,
    upsert_unit_from_dict,
)
from hg.modules.learning_units.unit_code import (
    UnitCode,
    normalize_dimension,
    normalize_level,
    normalize_pillar,
    parse_flat_unit_code,
    parse_unit_code,
)

log = logging.getLogger("hg.sync_units_from_drive")

DEFAULT_ROOT_FOLDER_ID = "1JeGr5jYk5IjarRxigtsyGEcZy_VXzNb3"
R2_KEY_PREFIX = "learning-units"
# Sin ffprobe/moviepy (regla dura: sin deps nuevas) no hay duración real del
# MP4 — placeholder. Andrés puede ajustar post-import cuando se lea metadata.
PLACEHOLDER_VIDEO_DURATION = 60

_VIDEO_MIME = "video/mp4"
_DOC_MIME = "application/vnd.google-apps.document"
_FOLDER_MIME = "application/vnd.google-apps.folder"
# Nombre del archivo de contenido de cada unidad (fuente de verdad).
_UNIT_JSON_NAME = "unit.json"
# Dinámicas propuestas que la plataforma todavía no soporta. Vive junto al unit.json y el
# sync la ignora siempre (nunca es contenido de la unit).
_DRAFT_DYNAMICS_NAME = "borrador_dinamicas.json"
# `hg-rc-004-slug`, `hg-pr-v0-001-slug`, `hg-sb-000-slug` → número de unidad.
_SLUG_NUMBER_RE = re.compile(r"^hg-[a-z]{2,3}(?:-[a-z]\d+)?-(\d{1,4})(?:-|$)")

# tiers de evidencia que acepta el schema CitationOut. Los Docs de Jorge traen
# valores fuera de este enum (``teórico``, ``neuroscience``) — se mapean al piso
# más conservador (``expert_opinion``) para no sobrevender la fuerza de la
# evidencia, con un warning para que Andrés corrija en la fuente.
_ALLOWED_TIERS = frozenset({"meta_analysis", "rct", "observational", "expert_opinion"})
_FALLBACK_TIER = "expert_opinion"

# Códigos de competencia válidos (enum de DB). Los Docs traen a veces un label
# libre (``Expertise``) en vez del código — se deja en null (competency_code es
# nullable y no es requisito de publish) con un warning.
_VALID_COMPETENCY_CODES = frozenset({"C1", "C2", "C3", "C4", "C5"})

# Genérico `<DIM>-L<n>-P<n>-<seq>` (TASK 1) — ya NO hardcodea `CP-`; tolera un
# sufijo después del seq (ej. `CP-L1-P1-001 - algo`).
# Prefijo de Área opcional (Capa Empresa · TASK 8): `[<AREA>-]<DIM>-L<n>-P<n>-<seq>`.
_FOLDER_NAME_RE = re.compile(
    r"^(?:([A-Z]{2,3})-)?([A-Z]{2,3})-L(\d{1,2})-([A-Z]{1,6}\d{0,2})-(\d{1,4})\b"
)
# Sufijo que algunos MP4 agregan al código (`… - VID1`, `… VID 2`). Se recorta
# antes de parsear el nombre del archivo como código de unidad.
_MP4_CODE_SUFFIX_RE = re.compile(r"\s*[-·]?\s*VID\s*\d+\s*$", re.IGNORECASE)
_VID_NUM_RE = re.compile(r"VID(\d+)", re.IGNORECASE)


def _vid_sort_key(name: str) -> tuple[int, str]:
    """Ordena los MP4 por el número de ``VID{n}`` del nombre, no por el nombre
    completo — algunos archivos vienen con el prefijo mal tipeado (visto:
    ``CP-P1-P3-003 - VID1.mp4`` en vez de ``CP-L1-...``), y un sort por nombre
    completo invertiría VID1/VID2. Fallback al nombre si no hay ``VID{n}``."""
    m = _VID_NUM_RE.search(name)
    return (int(m.group(1)) if m else 9999, name)

# Escapes que el export a texto plano de Google Docs agrega sobre el JSON
# (Docs "markdownea" guiones bajos, corchetes, etc.). Se revierten antes de
# parsear. NO se tocan comillas: el JSON embebido usa comillas rectas.
_MARKDOWN_ESCAPES = {
    r"\_": "_",
    r"\[": "[",
    r"\]": "]",
    r"\*": "*",
    r"\`": "`",
    r"\#": "#",
    r"\<": "<",
    r"\>": ">",
    r"\~": "~",
}


# ─────────────────────────── Parsers (puros, testeables sin I/O) ───────────────────────────


def parse_folder_name(folder_name: str) -> UnitCode | None:
    """``CP-L1-P2-001`` → ``UnitCode(dimension="CP", level=1, pillar="P2", number=1)``;
    ``CP-L1-IA-015`` → ``pillar="AI"``.

    Genérico (TASK 1): cualquier dimensión (2-3 letras), no solo ``CP``, y pilar
    numerado (``P<n>``) o nombrado (``AI``/``IA``…). Tolera sufijos después del
    seq. Devuelve ``None`` si el nombre no respeta la convención — el caller lo
    **reporta y saltea** (nunca importa mal en silencio).
    """
    m = _FOLDER_NAME_RE.match(folder_name.strip().upper())
    if not m:
        return None
    area = m.group(1)
    if area == "GEN":  # centinela de contenido general → sin Área
        area = None
    return UnitCode(
        area=area, dimension=normalize_dimension(m.group(2)), level=int(m.group(3)),
        pillar=normalize_pillar(m.group(4)), number=int(m.group(5)),
    )


def _code_from_mp4_name(mp4_name: str) -> UnitCode | None:
    """Deriva el código de la unidad del nombre de un MP4: ``PR-L1-V0-001.mp4``
    (o con sufijo ``… - VID1``) → ``UnitCode(dimension="PR", level=1,
    pillar="V0", number=1)``. Para dimensiones cuyo folder de unidad NO trae el
    código (``V0-001``), el nombre del video sí lo tiene."""
    stem = mp4_name.rsplit(".", 1)[0]  # sin extensión
    stem = _MP4_CODE_SUFFIX_RE.sub("", stem).strip()
    return parse_unit_code(stem)


def derive_unit_code(folder_name: str, mp4_names: list[str]) -> UnitCode | None:
    """Código de la unidad desde el nombre de carpeta (Carrera: ``CP-L1-P5-003``)
    y, si no respeta la convención, desde el nombre de un MP4 (Propósito/
    Relaciones: folder ``V0-001`` + video ``PR-L1-V0-001.mp4``). ``None`` si
    ninguna fuente parsea — el caller reporta y saltea."""
    code = parse_folder_name(folder_name)
    if code is not None:
        return code
    code = parse_flat_unit_code(folder_name)  # Wave 2 D2-D6: `EM-TRA-003`, `PS-000`
    if code is not None:
        return code
    for name in mp4_names:
        code = _code_from_mp4_name(name)
        if code is not None:
            return code
    return None


def parse_unit_json_text(text: str) -> dict[str, Any]:
    """Parsea el contenido de un ``unit.json`` (objeto JSON de una unit, con
    ``slug``). Tolera BOM. Levanta :class:`UnitDictError` si no es JSON válido o
    no tiene la forma esperada."""
    try:
        obj = json.loads(text.lstrip("\ufeff"))
    except json.JSONDecodeError as exc:
        raise UnitDictError(f"unit.json no parseable: {exc}") from exc
    if not isinstance(obj, dict) or "slug" not in obj:
        raise UnitDictError("unit.json no tiene la forma esperada (objeto con 'slug')")
    return obj


def code_from_unit_json(unit_json: dict[str, Any]) -> UnitCode:
    """Código de la unidad a partir de los campos del ``unit.json``, para carpetas
    cuyo nombre (y MP4) no traen el código (D3-D6: ``dimension_code`` poblado,
    ``pillar_code`` null, ``level_code`` ``GENERAL``).

    - ``dimension_code`` → normalizado al código canónico (RC→RE, SB→SA, EM→ES).
    - ``level_code`` → ``L1``..``L6``; ``GENERAL`` → ``L1``.
    - ``pillar_code`` → tal cual (normalizado) o ``None``.
    - ``unit_number`` → del JSON o, si falta, del slug (``hg-rc-004-…`` → 4).

    Levanta :class:`UnitDictError` (el caller reporta y saltea) si falta la
    dimensión, el nivel no es normalizable o no hay número de unidad."""
    dim = unit_json.get("dimension_code")
    if not isinstance(dim, str) or not dim.strip():
        raise UnitDictError("sin código en carpeta/MP4 y unit.json no trae 'dimension_code'")
    raw_level = unit_json.get("level_code")
    level = normalize_level(raw_level) if isinstance(raw_level, str) else None
    if level is None:
        raise UnitDictError(
            f"level_code {raw_level!r} no normalizable (esperado L1-L6 o GENERAL)"
        )
    number = unit_json.get("unit_number")
    if not isinstance(number, int):
        m = _SLUG_NUMBER_RE.match(str(unit_json.get("slug", "")).lower())
        if m is None:
            raise UnitDictError("sin 'unit_number' y no se puede derivar del slug")
        number = int(m.group(1))
    pillar = unit_json.get("pillar_code")
    return UnitCode(
        area=unit_json.get("area_code") or None,
        dimension=normalize_dimension(dim),
        level=int(level[1:]),
        pillar=normalize_pillar(pillar) if isinstance(pillar, str) and pillar.strip() else None,
        number=number,
    )


def extract_json_from_doc_text(doc_text: str) -> dict[str, Any]:
    """Extrae y parsea el JSON de la unit embebido en el texto del Google Doc.

    El Doc trae prosa alrededor del JSON y escapes de markdown que Docs agrega
    al exportar a texto plano. Se limpian los escapes y se parsea el primer
    objeto JSON válido con ``raw_decode`` (ignora prosa/basura después del ``}``
    de cierre — mismo problema del caracter suelto en ``HG-P1-L1-001.json``).
    """
    cleaned = doc_text
    for esc, repl in _MARKDOWN_ESCAPES.items():
        cleaned = cleaned.replace(esc, repl)

    start = cleaned.find("{")
    if start == -1:
        raise UnitDictError("no se encontró ningún objeto JSON ('{') en el Doc")
    try:
        obj, _ = json.JSONDecoder().raw_decode(cleaned[start:])
    except json.JSONDecodeError as exc:
        raise UnitDictError(f"JSON embebido en el Doc no parseable: {exc}") from exc
    if not isinstance(obj, dict) or "slug" not in obj:
        raise UnitDictError("el JSON del Doc no tiene la forma esperada (falta 'slug')")
    return obj


def _sanitize_citation(citation: dict[str, Any], slug: str) -> dict[str, Any]:
    """Ajusta una citación de un Doc de Jorge al schema ``CitationOut`` (estricto)
    sin perder información:

    - ``doi_or_url`` ausente o vacío → ``""`` (la unit queda como borrador: la
      validación de publish exige un DOI/URL no vacío — hay que completarlo en
      la fuente).
    - ``tier`` fuera del enum (``teórico``, ``neuroscience``, ...) → mapeado a
      ``expert_opinion`` (piso conservador), con warning.

    ``text`` / ``source`` / ``year`` se conservan tal cual (en los Docs reales
    siempre vienen bien formados)."""
    c = dict(citation)
    if not c.get("doi_or_url"):
        if "doi_or_url" not in c:
            c["doi_or_url"] = ""
        log.warning(
            "  %s: citación sin doi_or_url — queda vacío (unit NO publicable hasta "
            "completarlo en el Doc): %r",
            slug, c.get("text"),
        )
    tier = c.get("tier")
    if tier not in _ALLOWED_TIERS:
        log.warning(
            "  %s: tier %r fuera del enum — mapeado a %r (corregir en el Doc): %r",
            slug, tier, _FALLBACK_TIER, c.get("text"),
        )
        c["tier"] = _FALLBACK_TIER
    return c


def _sanitize_visual_slots(block: dict[str, Any], slug: str) -> dict[str, Any]:
    """``hero_stat`` / ``checklist_items`` de un bloque de texto: si no cumplen el
    schema (largos, forma) se descartan con warning en vez de tirar abajo la
    ingesta de toda la unit — son capa visual opcional."""
    out = dict(block)
    if out.get("hero_stat") is not None:
        try:
            out["hero_stat"] = HeroStat.model_validate(out["hero_stat"]).model_dump()
        except ValidationError:
            log.warning("  %s: hero_stat inválido — se ignora (corregir en el Doc): %r", slug, out["hero_stat"])
            out["hero_stat"] = None
    if out.get("checklist_items") is not None:
        try:
            items = TypeAdapter(list[ChecklistItem]).validate_python(out["checklist_items"])
            out["checklist_items"] = [i.model_dump() for i in items[:5]]
        except ValidationError:
            log.warning(
                "  %s: checklist_items inválido — se ignora (corregir en el Doc): %r",
                slug, out["checklist_items"],
            )
            out["checklist_items"] = None
    return out


def sanitize_unit_json(unit_json: dict[str, Any]) -> dict[str, Any]:
    """Normaliza un Doc de Jorge para que sea ingestable por
    ``upsert_unit_from_dict`` (schemas + enums estrictos), sin perder contenido:

    - ``competency_code`` con un label libre (no C1-C5) → ``null`` (nullable, no
      es requisito de publish), con warning.
    - citaciones de los ``text_evidence`` y ``predict_reveal`` → :func:`_sanitize_citation`.
    - tags de presentación de los bloques de texto (template/tone/format/…) →
      agrupados y validados en ``block["presentation"]``; los inválidos se ignoran
      con warning (:func:`sanitize_presentation`).

    El resto del contenido no se toca."""
    slug = unit_json.get("slug", "?")
    out = dict(unit_json)

    cc = out.get("competency_code")
    if cc is not None and cc not in _VALID_COMPETENCY_CODES:
        log.warning(
            "  %s: competency_code %r inválido (no es C1-C5) — se deja en null "
            "(corregir en el Doc): ", slug, cc,
        )
        out["competency_code"] = None

    blocks: list[dict[str, Any]] = []
    for b in out.get("blocks", []):
        if b.get("type") in ("text_evidence", "predict_reveal") and isinstance(b.get("citation"), dict):
            b = {**b, "citation": _sanitize_citation(b["citation"], slug)}
        if str(b.get("type", "")).startswith("text_"):
            b = {
                **_sanitize_visual_slots(b, slug),
                "presentation": sanitize_presentation(b, slug),
            }
        blocks.append(b)
    out["blocks"] = blocks
    return out


def _is_video_block(block: dict[str, Any]) -> bool:
    return str(block.get("type", "")).startswith("video")


def build_video_blocks(video_urls: list[str]) -> list[dict[str, Any]]:
    """Arma dicts de video_block para prepender (units cuyo JSON NO trae slots
    de video — "familia B").

    El primero es ``video_intro``; los siguientes, ``video_teaching`` (una unit
    puede traer 2 MP4). ``duration_seconds`` es un placeholder (sin ffprobe).
    """
    blocks: list[dict[str, Any]] = []
    for i, url in enumerate(video_urls, start=1):
        blocks.append(
            {
                "type": "video_intro" if i == 1 else "video_teaching",
                "required": True,
                "video_url": url,
                "duration_seconds": PLACEHOLDER_VIDEO_DURATION,
                "eyebrow_label": f"VIDEO {i}",
            }
        )
    return blocks


def _fill_video_slot(slot: dict[str, Any], url: str) -> dict[str, Any]:
    """Convierte un slot de video del JSON de Jorge en un video_block válido:
    setea ``video_url`` con la URL real de R2, conserva ``duration_seconds`` /
    ``eyebrow_label`` / ``required`` / ``subtitle_url`` / ``transcript_text`` y descarta los campos placeholder de
    referencia que traen los Docs (``video_id``, ``youtube_video_id``,
    ``video_url_or_id``, ``internal_video_id``, ...) — ninguno es una URL usable."""
    filled = {
        "type": slot["type"],
        "required": slot.get("required", True),
        "video_url": url,
        "duration_seconds": slot.get("duration_seconds") or PLACEHOLDER_VIDEO_DURATION,
        "eyebrow_label": slot.get("eyebrow_label"),
    }
    # Accesibilidad: subtítulos y transcripción escritos por el equipo, si vienen.
    for key in ("subtitle_url", "transcript_text"):
        if slot.get(key):
            filled[key] = slot[key]
    return filled


def assemble_unit_dict(unit_json: dict[str, Any], video_urls: list[str]) -> dict[str, Any]:
    """Combina el JSON de la unit con los MP4 reales (URLs de R2) y devuelve el
    dict listo para :func:`upsert_unit_from_dict`.

    Dos formas de JSON conviven en el Drive de Jorge:

    - **Familia A** — el JSON ya trae slots de video (``video_intro`` /
      ``video_teaching`` / ``video_closing``) en sus posiciones, con duraciones
      y eyebrows reales pero sin URL reproducible. Se rellenan los slots **en
      orden** con los MP4 disponibles (VID1→primer slot, ...) y se **descartan**
      los slots que no tienen MP4 (típicamente el ``video_closing``: nunca hay 3
      MP4). Como descartar/rellenar corre las posiciones, los
      ``requires_evidence_position`` se recalculan **simbólicamente** (siguiendo
      al bloque destino, no al número).
    - **Familia B** — el JSON no trae slots; se prepend-ean los MP4 como
      ``video_intro`` + ``video_teaching`` (``build_video_blocks``).

    ``requires_evidence_position`` en el JSON de Jorge apunta al índice real del
    ``text_evidence`` (verificado: incluye los video slots), así que se resuelve
    a ese bloque antes de mover nada y se reescribe al índice final.
    """
    raw = [dict(b) for b in unit_json.get("blocks", [])]
    # Etiqueta temporal para seguir cada bloque a través del reordenamiento.
    for i, b in enumerate(raw):
        b["_uid"] = i
    # Resolver requires_evidence_position → uid del bloque destino (antes de mover).
    for b in raw:
        if b.get("type") == "text_solution" and b.get("requires_evidence_position"):
            p = b["requires_evidence_position"]
            b["_ev_uid"] = raw[p - 1]["_uid"] if 1 <= p <= len(raw) else None

    if any(_is_video_block(b) for b in raw):
        # Familia A: rellenar slots en orden, descartar los sin MP4.
        urls = iter(video_urls)
        final: list[dict[str, Any]] = []
        for b in raw:
            if _is_video_block(b):
                url = next(urls, None)
                if url is None:
                    continue  # slot sin MP4 (p.ej. closing) → se descarta
                filled = _fill_video_slot(b, url)
                filled["_uid"] = b["_uid"]
                final.append(filled)
            else:
                final.append(b)
    else:
        # Familia B: prepend (los video_blocks nuevos no tienen _uid, no son destino).
        final = build_video_blocks(video_urls) + raw

    # Recalcular requires_evidence_position al índice final del bloque destino.
    uid_to_pos = {b["_uid"]: i + 1 for i, b in enumerate(final) if "_uid" in b}
    for b in final:
        if b.get("type") == "text_solution" and b.get("_ev_uid") is not None:
            b["requires_evidence_position"] = uid_to_pos.get(b["_ev_uid"])
    for b in final:
        b.pop("_uid", None)
        b.pop("_ev_uid", None)

    return {**unit_json, "blocks": final}


# ─────────────────────────── R2 upload ───────────────────────────


def upload_mp4_to_r2(local_path: Path, slug: str, vid_num: int) -> str:
    """Sube un MP4 a ``{prefix}/{slug}/VID{n}.mp4`` en el bucket R2 configurado y
    devuelve la URL pública (servida por el CDN, ``r2_public_base_url``).

    Reusa ``hg.core.storage.upload_file`` (dry-run-safe: sin credenciales R2,
    loguea y devuelve la URL esperada sin subir)."""
    key = f"{R2_KEY_PREFIX}/{slug}/VID{vid_num}.mp4"
    return upload_file(local_path, key, _VIDEO_MIME)


def existing_r2_url(slug: str, vid_num: int) -> str:
    """URL pública del MP4 YA subido a R2 (misma key que ``upload_mp4_to_r2``),
    sin subir nada. Para ``--skip-upload`` (poblar una DB nueva cuando los
    videos ya están en R2 — p.ej. prod). Reusa `_public_url` de storage para
    que la URL sea byte-idéntica a la que persistió el upload original."""
    from hg.core.storage import _public_url

    return _public_url(f"{R2_KEY_PREFIX}/{slug}/VID{vid_num}.mp4")


# ─────────────────────────── Fuente de folders (Drive / local) ───────────────────────────


@dataclass
class FolderPayload:
    """Un sub-folder a procesar, con acceso perezoso a su Doc y sus MP4."""

    name: str
    _doc_text_fn: Any  # () -> str
    _mp4_paths_fn: Any  # (tmp_dir: Path | None) -> list[Path]
    mp4_count: int = 0
    mp4_names: list[str] = field(default_factory=list)  # para derivar el código
    source: str = "doc"  # "unit.json" (fuente de verdad) | "doc" (fallback legacy)
    extra: dict[str, Any] = field(default_factory=dict)

    def doc_text(self) -> str:
        """Texto del contenido de la unidad: el ``unit.json`` o, en el fallback
        legacy, el texto del Google Doc (ver ``source``)."""
        return self._doc_text_fn()

    def mp4_paths(self, tmp_dir: Path | None) -> list[Path]:
        return self._mp4_paths_fn(tmp_dir)


# ---- Drive API (lazy import, mismo patrón que scripts/migrate_videos_to_r2.py) ----


def _drive_service() -> Any:
    import os

    from google.oauth2 import service_account  # type: ignore[import-untyped]
    from googleapiclient.discovery import build  # type: ignore[import-untyped]

    creds = service_account.Credentials.from_service_account_file(
        os.environ["GOOGLE_APPLICATION_CREDENTIALS"],
        scopes=["https://www.googleapis.com/auth/drive.readonly"],
    )
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def _drive_list_children(service: Any, folder_id: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    page_token = None
    while True:
        resp = (
            service.files()
            .list(
                q=f"'{folder_id}' in parents and trashed=false",
                fields="nextPageToken, files(id,name,mimeType)",
                pageToken=page_token,
                pageSize=200,
                # Shared Drives ("5. Videos Final Version" vive en uno): sin estos
                # flags la API devuelve 0 hijos.
                supportsAllDrives=True,
                includeItemsFromAllDrives=True,
            )
            .execute()
        )
        items.extend(resp.get("files", []))
        page_token = resp.get("nextPageToken")
        if not page_token:
            break
    return items


def _drive_export_doc(service: Any, doc_id: str) -> str:
    content = service.files().export(fileId=doc_id, mimeType="text/plain").execute()
    return content.decode("utf-8") if isinstance(content, bytes) else content


def _drive_read_text(service: Any, file_id: str) -> str:
    """Contenido de un archivo de Drive (no-Doc, ej. ``unit.json``) como texto."""
    content = service.files().get_media(fileId=file_id, supportsAllDrives=True).execute()
    return content.decode("utf-8") if isinstance(content, bytes) else content


def _find_unit_json(children: list[dict[str, Any]]) -> dict[str, Any] | None:
    return next(
        (c for c in children
         if c["mimeType"] != _FOLDER_MIME and c["name"].strip().lower() == _UNIT_JSON_NAME),
        None,
    )


def _drive_download_media(service: Any, file_id: str, dest: Path) -> None:
    from googleapiclient.http import MediaIoBaseDownload  # type: ignore[import-untyped]

    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("wb") as fh:
        downloader = MediaIoBaseDownload(
            fh, service.files().get_media(fileId=file_id, supportsAllDrives=True)
        )
        done = False
        while not done:
            _, done = downloader.next_chunk()


# Profundidad máxima de recursión al buscar folders de unidad. El árbol real
# anida Dimensión → (Nivel/Estado) → [folder de unidad] → Doc+MP4, y algunas
# dimensiones meten un nivel extra — 5 cubre con holgura.
_MAX_TRAVERSAL_DEPTH = 5


def _iter_unit_folder_entries(service: Any, folder_id: str, depth: int = 0) -> Iterator[dict[str, Any]]:
    """Folders de **unidad** = los que contienen directamente el contenido (un
    ``unit.json``, o en el fallback legacy un Google Doc) **y** al menos un MP4.
    Se recursa en los demás (dimensión/
    nivel/estado, que agrupan) hasta ``_MAX_TRAVERSAL_DEPTH``.

    Detectar por contenido (no por nombre de carpeta) soporta tanto Carrera
    (folder ``CP-L1-P5-003`` con el código en el nombre) como Propósito/
    Relaciones (folder ``V0-001`` con el código en el nombre del MP4). Exigir
    Doc **+** MP4 evita marcar como unidad a los folders de estado (``V1 -
    Latente``) que traen los **guiones** como Docs pero cuyos videos viven en las
    subcarpetas — así se recursa en ellos y se llega a las unidades reales."""
    for entry in _drive_list_children(service, folder_id):
        if entry["mimeType"] != _FOLDER_MIME:
            continue
        children = _drive_list_children(service, entry["id"])
        has_doc = _find_unit_json(children) is not None or any(
            c["mimeType"] == _DOC_MIME for c in children
        )
        has_mp4 = any(c["mimeType"] == _VIDEO_MIME for c in children)
        if has_doc and has_mp4:
            yield entry
        elif depth < _MAX_TRAVERSAL_DEPTH:
            yield from _iter_unit_folder_entries(service, entry["id"], depth + 1)


def _drive_folders(root_folder_id: str, only: str | None) -> Iterator[FolderPayload]:
    service = _drive_service()
    for entry in _iter_unit_folder_entries(service, root_folder_id):
        name = entry["name"]
        if only and name != only:
            continue
        children = _drive_list_children(service, entry["id"])
        unit_json_file = _find_unit_json(children)
        docs = [c for c in children if c["mimeType"] == _DOC_MIME]
        mp4s = sorted(
            (c for c in children if c["mimeType"] == _VIDEO_MIME),
            key=lambda c: _vid_sort_key(c["name"]),
        )
        if unit_json_file is None and not docs:
            log.warning("  %s: sin unit.json ni Google Doc — se saltea", name)
            continue

        if unit_json_file is not None:
            source = "unit.json"

            def _doc_text(file_id: str = unit_json_file["id"]) -> str:
                return _drive_read_text(service, file_id)
        else:
            source = "doc"
            log.warning("  %s: sin unit.json — se usa el JSON embebido en el Doc (legacy)", name)

            def _doc_text(file_id: str = docs[0]["id"]) -> str:
                return _drive_export_doc(service, file_id)

        def _mp4_paths(tmp_dir: Path | None, files: list[dict[str, Any]] = mp4s) -> list[Path]:
            assert tmp_dir is not None
            out: list[Path] = []
            for i, f in enumerate(files, start=1):
                dest = tmp_dir / f"VID{i}.mp4"
                _drive_download_media(service, f["id"], dest)
                out.append(dest)
            return out

        yield FolderPayload(name=name, _doc_text_fn=_doc_text, _mp4_paths_fn=_mp4_paths,
                            mp4_count=len(mp4s), mp4_names=[c["name"] for c in mp4s],
                            source=source)


# ---- Carpeta local (rclone / Drive ya sincronizado a disco) ----


def _local_folders(root: Path, only: str | None) -> Iterator[FolderPayload]:
    for sub in sorted(p for p in root.iterdir() if p.is_dir()):
        name = sub.name
        unit_json_path = sub / _UNIT_JSON_NAME
        if not (unit_json_path.is_file() or _FOLDER_NAME_RE.match(name)):
            continue
        if only and name != only:
            continue
        # unit.json (fuente de verdad) o, legacy, Doc exportado (.txt) / JSON directo.
        docs = (
            [unit_json_path]
            if unit_json_path.is_file()
            else sorted(sub.glob("*.txt"))
            + sorted(p for p in sub.glob("*.json") if p.name.strip().lower() != _DRAFT_DYNAMICS_NAME)
        )
        mp4s = sorted(sub.glob("*.mp4"), key=lambda p: _vid_sort_key(p.name))
        if not docs:
            log.warning("  %s: sin .txt/.json — se saltea", name)
            continue

        def _doc_text(doc_path: Path = docs[0]) -> str:
            return doc_path.read_text(encoding="utf-8")

        def _mp4_paths(tmp_dir: Path | None, files: list[Path] = mp4s) -> list[Path]:
            return list(files)  # ya están en disco

        yield FolderPayload(name=name, _doc_text_fn=_doc_text, _mp4_paths_fn=_mp4_paths,
                            mp4_count=len(mp4s), mp4_names=[p.name for p in mp4s],
                            source="unit.json" if docs[0] == unit_json_path else "doc")


def _iter_folders(args: argparse.Namespace) -> Iterator[FolderPayload]:
    if args.local_folder or args.skip_drive_download:
        root = Path(args.local_folder) if args.local_folder else Path.cwd()
        if not root.is_dir():
            raise SystemExit(f"--local-folder no es un directorio: {root}")
        log.info("modo carpeta local: %s", root)
        yield from _local_folders(root, args.only)
    else:
        log.info("modo Google Drive API: root-folder-id=%s", args.root_folder_id)
        yield from _drive_folders(args.root_folder_id, args.only)


# ─────────────────────────── Procesamiento ───────────────────────────


@dataclass
class SyncStats:
    folders: int = 0
    mp4s: int = 0
    published: int = 0
    drafts: int = 0
    failed: int = 0
    skipped: int = 0
    updated: int = 0  # units existentes actualizadas in-place (--update-existing)
    blocked: int = 0  # update NO aplicado: dejaría de validar una unit publicada


def _service_account_email() -> str | None:
    """client_email del JSON del service account (best-effort, para los mensajes
    de error de acceso a Drive)."""
    import json
    import os

    path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
    if not path or not Path(path).is_file():
        return None
    try:
        return json.loads(Path(path).read_text()).get("client_email")
    except (OSError, ValueError):
        return None


def _drive_error_hint(exc: Exception) -> str | None:
    """Traduce un ``googleapiclient.errors.HttpError`` a un mensaje accionable.
    Devuelve ``None`` si no es un error de Drive reconocible (el caller re-raise).

    Se detecta por nombre de clase para no importar googleapiclient acá (import
    perezoso — el módulo carga sin las deps de Drive)."""
    if type(exc).__name__ != "HttpError":
        return None
    status = getattr(getattr(exc, "resp", None), "status", None)
    text = str(exc)
    email = _service_account_email()
    who = f" ({email})" if email else ""

    if "accessNotConfigured" in text or "has not been used in project" in text:
        return (
            "Google Drive API deshabilitada en el proyecto del service account. "
            "Habilitala en https://console.cloud.google.com/apis/library/drive.googleapis.com "
            "(mismo proyecto que el JSON de credenciales), esperá 1-2 min y reintentá."
        )
    if status == 404:
        return (
            f"Folder de Drive no encontrado o sin acceso. Compartí el folder (rol Lector) "
            f"con el service account{who} y reintentá."
        )
    if status == 403:
        return (
            f"Drive devolvió 403 (acceso denegado). Verificá que el folder esté compartido "
            f"con el service account{who}.\n  detalle: {text}"
        )
    return f"Error de Google Drive: {text}"


def _update_existing(
    db: Any, slug: str, unit_dict: dict[str, Any], args: argparse.Namespace,
    stats: SyncStats, finish: Any,
) -> None:
    """Actualiza in-place (sin borrar) una unit existente — conserva intentos,
    asignaciones, rutas y progreso por bloque. Si la unit estaba publicada y
    con el contenido nuevo dejaría de validar, NO se aplica (rollback) para no
    degradar una unit en uso."""
    from sqlalchemy import select

    from hg.modules.learning_units.models import LearningUnit

    unit = db.scalar(select(LearningUnit).where(LearningUnit.slug == slug))
    assert unit is not None
    was_published = unit.published_at is not None
    report = update_unit_in_place(db, unit, unit_dict)
    summary = (
        f"bloques: {report.matched} conservados, {report.added} nuevos, {report.removed} quitados"
        f" · quiz recreados: {report.quiz_questions_replaced}"
        f" · progreso perdido: {report.block_progress_lost} bloques, {report.quiz_responses_lost} respuestas quiz,"
        f" {report.interactive_responses_lost} respuestas de dinámicas"
    )
    if report.validation_errors and was_published:
        db.rollback()
        log.warning(
            "  ⛔ %s (PUBLICADA) NO se actualizó — el contenido nuevo no pasa la validación de "
            "publish:\n    - %s", slug, "\n    - ".join(report.validation_errors),
        )
        stats.blocked += 1
        return
    if not was_published and not report.validation_errors and not args.no_publish:
        # Borrador que con el contenido nuevo ya es publicable.
        try_publish(db, unit)
    finish()
    verb = "actualizaría" if args.dry_run else "actualizada"
    state = "publicada" if unit.published_at is not None else "BORRADOR"
    log.info("  🔄 %s %s in-place (%s) · %s", slug, verb, state, summary)
    if report.validation_errors:
        log.warning("    sigue como borrador: %s", "; ".join(report.validation_errors))
    stats.updated += 1


def _unit_exists(slug: str) -> bool:
    from sqlalchemy import select

    from hg.modules.learning_units.models import LearningUnit

    db = SessionLocal()
    try:
        return db.scalar(select(LearningUnit.id).where(LearningUnit.slug == slug)) is not None
    finally:
        db.close()


def _warn_on_code_mismatch(folder_name: str, code: UnitCode, unit_json: dict[str, Any]) -> None:
    """Avisa si el código derivado de carpeta/MP4 contradice la dimensión o el
    nivel que declara el unit.json (gana el de carpeta/MP4; el aviso permite
    corregir la fuente). Los valores no normalizables (ej. ``V0`` como nivel) no
    se comparan."""
    dim = unit_json.get("dimension_code")
    if isinstance(dim, str) and dim.strip() and normalize_dimension(dim) != code.dimension:
        log.warning(
            "  %s: dimension_code del unit.json (%r) ≠ código de carpeta/MP4 (%r) — gana el de carpeta",
            folder_name, dim, code.dimension,
        )
    lvl = unit_json.get("level_code")
    norm = normalize_level(lvl) if isinstance(lvl, str) else None
    if norm is not None and norm != f"L{code.level}":
        log.warning(
            "  %s: level_code del unit.json (%r) ≠ código de carpeta/MP4 (L%d) — gana el de carpeta",
            folder_name, lvl, code.level,
        )


def _process_folder(
    folder: FolderPayload, args: argparse.Namespace, stats: SyncStats
) -> None:
    if folder.name in (getattr(args, "skip_folder", None) or ()):
        log.warning("  %s: excluida (--skip-folder) — no se toca", folder.name)
        stats.skipped += 1
        return

    # 1. Contenido: el unit.json de la carpeta (fuente de verdad) o, fallback
    #    legacy, el JSON embebido en el Google Doc.
    try:
        text = folder.doc_text()
    except Exception as exc:
        hint = _drive_error_hint(exc)
        if hint is None:
            raise
        log.error("  %s: %s — se saltea", folder.name, hint)
        stats.failed += 1
        return

    try:
        unit_json = (
            parse_unit_json_text(text)
            if folder.source == "unit.json"
            else extract_json_from_doc_text(text)
        )
    except UnitDictError as exc:
        log.error("  %s: %s — se saltea", folder.name, exc)
        stats.failed += 1
        return

    # 2. Código de la unidad (dimensión/nivel/pilar/número). Prioridad: nombre de
    #    carpeta (Carrera: `CP-L1-P5-003`) → nombre del MP4 (Propósito: folder
    #    `V0-001` + `PR-L1-V0-001.mp4`) → campos del unit.json (D3-D6: sin nivel ni
    #    pilar en el nombre; `GENERAL` → L1, dimensión normalizada). Si ninguna
    #    fuente sirve, se REPORTA y se saltea (nunca se importa mal en silencio).
    code = derive_unit_code(folder.name, folder.mp4_names)
    if code is None:
        try:
            code = code_from_unit_json(unit_json)
        except UnitDictError as exc:
            log.warning(
                "  %s: código fuera de convención <DIM>-L<n>-<PILAR>-<seq> "
                "(ni en carpeta ni en MP4) y unit.json no alcanza: %s — se saltea",
                folder.name, exc,
            )
            stats.failed += 1
            return
    else:
        _warn_on_code_mismatch(folder.name, code, unit_json)

    unit_json = sanitize_unit_json(unit_json)
    try:  # antes de subir videos o tocar la DB, y también en --dry-run
        check_block_types(unit_json["blocks"])
    except UnitDictError as exc:
        log.error("  %s: %s — se saltea", folder.name, exc)
        stats.failed += 1
        return
    # Override autoritativo con el código derivado (la clave `pillar_code` del
    # contenido es dato externo y a veces mete el pilar dentro de lo que debería
    # ser la dimensión; se descarta y se re-deriva). `pillar_code` puede ser None
    # (dimensiones sin pilares, D3-D6).
    unit_json["dimension_code"] = code.dimension
    unit_json["area_code"] = code.area  # None = general (Capa Empresa · TASK 8)
    unit_json.pop("pillar_code", None)  # descartar el pillar_code externo
    unit_json["pillar_code"] = code.pillar  # CE-07: código string (o None)
    unit_json["unit_number"] = code.number
    unit_json["level_code"] = f"L{code.level}"
    slug = unit_json.get("slug", "<sin-slug>")
    log.info("→ %s · slug=%s · %d video(s)", folder.name, slug, folder.mp4_count)
    stats.folders += 1
    stats.mp4s += folder.mp4_count

    exists = _unit_exists(slug) if (args.update_existing or args.skip_existing) else False
    update_mode = args.update_existing and exists

    if args.dry_run and not args.update_existing:
        log.info("  [DRY RUN] no se sube a R2 ni se escribe en DB")
        return
    if args.dry_run and not exists:
        log.info("  [DRY RUN] unit NUEVA — se crearía (no se sube a R2 ni se escribe en DB)")
        return

    # 0. Add-only (--skip-existing): no tocar units que ya existen (preserva su
    #    contenido y, sobre todo, los attempts/progreso de usuarios — el upsert es
    #    delete+recreate con CASCADE). Se decide ANTES de descargar/subir videos
    #    para no re-subir a R2 los MP4 de units que se van a saltear.
    #    (--update-existing tiene precedencia: las existentes se actualizan in-place.)
    if args.skip_existing and exists and not args.update_existing:
        log.info("  ⏭️  %s ya existe — se saltea (--skip-existing)", slug)
        stats.skipped += 1
        return

    # 1. URLs de los videos en R2. Con --skip-upload (los MP4 ya están subidos,
    #    p.ej. poblar la DB de prod) se reusan las URLs deterministas sin
    #    descargar de Drive ni re-subir a R2 — sólo se hace el upsert. Al
    #    ACTUALIZAR una unit existente los videos ya están en R2 (misma key
    #    determinista): se reusan, salvo --replace-videos (video nuevo: se
    #    sobrescribe el MP4 en la misma key; nunca en --dry-run).
    replace_videos = getattr(args, "replace_videos", False) and not args.dry_run
    if args.skip_upload or (update_mode and not replace_videos):
        video_urls = [existing_r2_url(slug, i) for i in range(1, folder.mp4_count + 1)]
    else:
        # Descargar (si Drive) + subir MP4 a R2. Un fallo acá (download de Drive
        # o upload a R2) no debe abortar el lote — se saltea el folder.
        try:
            with tempfile.TemporaryDirectory(prefix=f"lu_{slug}_") as tmp:
                mp4_paths = folder.mp4_paths(Path(tmp))
                video_urls = [
                    upload_mp4_to_r2(path, slug, i) for i, path in enumerate(mp4_paths, start=1)
                ]
        except Exception as exc:
            hint = _drive_error_hint(exc)
            log.error("  %s: fallo al descargar/subir videos: %s — se saltea", slug, hint or exc)
            stats.failed += 1
            return

    # 2. Armar dict + upsert + publish (resiliente).
    unit_dict = assemble_unit_dict(unit_json, video_urls)
    db = SessionLocal()
    # En --dry-run (sólo con --update-existing) todo corre igual pero se revierte.
    finish = db.rollback if args.dry_run else db.commit
    try:
        if update_mode:
            _update_existing(db, slug, unit_dict, args, stats, finish)
            return
        unit = upsert_unit_from_dict(db, unit_dict, publish=False)
        db.flush()
        # Pre-seed del sub-badge de pilar (Capa Empresa · TASK 6.3): el sync corre
        # con permisos para crear en `badges`; el unlock (hg_app) solo hace INSERT
        # en user_badges. Idempotente.
        if code.pillar is not None:
            from hg.modules.badges.progression import ensure_pillar_badge

            ensure_pillar_badge(db, code.dimension, code.pillar)
        if args.no_publish:
            db.commit()
            log.info("  ✓ %s creada como borrador (--no-publish)", slug)
            stats.drafts += 1
            return
        errors = try_publish(db, unit)
        db.commit()
        if errors:
            log.warning(
                "  ⚠️  %s quedó como BORRADOR — no pasó validación de publish:\n    - %s",
                slug, "\n    - ".join(errors),
            )
            stats.drafts += 1
        else:
            log.info("  ✅ %s publicada", slug)
            stats.published += 1
    except UnitDictError as exc:
        db.rollback()
        log.error("  %s: JSON de la unit inválido: %s", slug, exc)
        stats.failed += 1
    except Exception:
        db.rollback()
        log.exception("  %s: error inesperado — se saltea", slug)
        stats.failed += 1
    finally:
        db.close()


def run(args: argparse.Namespace) -> SyncStats:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if not args.dry_run and not r2_configured():
        # Sin R2, `_public_url` no tiene base absoluta y arma rutas relativas
        # (`/learning-units/...`); `VideoBlockCreate` exige http(s):// → cada unit
        # con video fallaría con un error opaco de validación. Cortamos temprano
        # con un mensaje accionable en vez de crashear unit por unit.
        raise SystemExit(
            "R2 no está configurado: los video_url saldrían como rutas relativas "
            "y VideoBlockCreate exige http(s):// — cada unidad con video fallaría.\n"
            "Configurá las credenciales R2 de PROD en el entorno y reintentá:\n"
            "  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, "
            "R2_BUCKET, R2_PUBLIC_BASE_URL\n"
            "O usá --dry-run para validar el contenido sin escribir en R2 ni en la DB."
        )
    stats = SyncStats()
    try:
        for folder in _iter_folders(args):
            _process_folder(folder, args, stats)
    except Exception as exc:
        hint = _drive_error_hint(exc)
        if hint is None:
            raise
        log.error(hint)
        return stats

    log.info(
        "listo · folders=%d · mp4s=%d · publicadas=%d · borradores=%d · fallidas=%d · saltadas=%d"
        " · actualizadas=%d · bloqueadas=%d",
        stats.folders, stats.mp4s, stats.published, stats.drafts, stats.failed, stats.skipped,
        stats.updated, stats.blocked,
    )
    return stats


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root-folder-id", default=DEFAULT_ROOT_FOLDER_ID)
    parser.add_argument("--only", help="Sólo procesar 1 folder por nombre (ej CP-L1-P1-001)")
    parser.add_argument("--dry-run", action="store_true",
                        help="lista lo que haría; no sube a R2 ni escribe en DB")
    parser.add_argument("--local-folder",
                        help="leer sub-folders desde disco en vez de Drive API")
    parser.add_argument("--skip-drive-download", action="store_true",
                        help="no usar Drive API (implica modo carpeta local, default cwd)")
    parser.add_argument("--no-publish", action="store_true",
                        help="crear las units como borrador sin intentar publicarlas")
    parser.add_argument("--skip-upload", action="store_true",
                        help="no descarga de Drive ni sube a R2; reusa las URLs de R2 ya "
                             "subidas (para poblar una DB nueva, p.ej. prod, con los videos "
                             "ya presentes en R2)")
    parser.add_argument("--skip-folder", action="append", default=[], metavar="NOMBRE",
                        help="excluir un folder de unidad por nombre (repetible). Para folders "
                             "con contenido ambiguo (slug duplicado, JSON de otra unidad) que "
                             "hay que corregir en Drive antes de sincronizar")
    parser.add_argument("--update-existing", action="store_true",
                        help="actualiza IN-PLACE las units que ya existen (conserva su id, los "
                             "ids de bloque y todo el progreso de usuarios; reusa los videos ya "
                             "en R2). Con --dry-run corre todo y lo revierte")
    parser.add_argument("--replace-videos", action="store_true",
                        help="con --update-existing: descarga los MP4 de Drive y sobrescribe los "
                             "de R2 (misma key) en vez de reusar los ya subidos. Ignorado en "
                             "--dry-run")
    parser.add_argument("--skip-existing", action="store_true",
                        help="add-only: no re-crea units cuyo slug ya existe en la DB "
                             "(preserva su contenido y los attempts/progreso de usuarios)")
    run(parser.parse_args())


if __name__ == "__main__":
    main()
