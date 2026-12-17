#!/usr/bin/env python3
"""Power HTML promo video · 旁白合成（edge-tts / zh-CN-XiaoxiaoNeural）"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".tools"))
import edge_tts  # noqa: E402

SCRIPT = ROOT / "src" / "script.json"
OUT = ROOT / "assets" / "audio" / "vo"


async def synth(item):
    out = OUT / f"{item['id']}.mp3"
    comm = edge_tts.Communicate(
        item["text"], item.get("voice", "zh-CN-XiaoxiaoNeural"),
        rate=item.get("rate", "+0%"), pitch=item.get("pitch", "+0Hz"),
    )
    await comm.save(str(out))
    return out


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    items = json.loads(SCRIPT.read_text(encoding="utf-8"))
    for item in items:
        p = await synth(item)
        print(f"[tts] {item['id']:8s} -> {p.name} ({p.stat().st_size} bytes)")
    # 生成元数据
    meta = []
    ffprobe = ROOT / "node_modules" / "@ffprobe-installer" / "win32-x64" / "ffprobe.exe"
    for item in items:
        p = OUT / f"{item['id']}.mp3"
        dur = float(subprocess.check_output([
            str(ffprobe), "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(p),
        ], text=True).strip())
        meta.append({**item, "duration": round(dur, 3), "file": f"assets/audio/vo/{p.name}"})
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print("[tts] total VO seconds:", round(sum(m["duration"] for m in meta), 2))


if __name__ == "__main__":
    asyncio.run(main())