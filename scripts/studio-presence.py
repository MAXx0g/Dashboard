#!/usr/bin/env python3
"""
StudioHub V2 — Lightweight Live Tool Presence Watcher
=====================================================
Detects active tool window/process titles every 30s and sends a heartbeat
to POST /api/heartbeat.

Privacy Guarantee:
- Zero screenshots, zero keystrokes, zero file contents, zero private titles sent.
- Only sends the matched tool enum:
  "Claude CLI" | "Antigravity" | "ChatGPT" | "Roblox Studio" | "Manual"

Usage:
  python scripts/studio-presence.py --url https://your-studio-domain.vercel.app --token YOUR_PERSONAL_TOKEN

Or with environment variables:
  STUDIOHUB_URL=http://localhost:3000 STUDIOHUB_TOKEN=your_token python scripts/studio-presence.py
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import platform
import subprocess
import sys
import time
import urllib.error
import urllib.request
from typing import Optional

TOOL_PATTERNS: list[tuple[str, str]] = [
    ("claude", "Claude CLI"),
    ("antigravity", "Antigravity"),
    ("chatgpt", "ChatGPT"),
    ("robloxstudio", "Roblox Studio"),
    ("roblox studio", "Roblox Studio"),
]


def get_windows_context() -> str:
    """Return active foreground window title + running process names on Windows."""
    parts: list[str] = []
    try:
        user32 = ctypes.windll.user32  # type: ignore[attr-defined]
        hwnd = user32.GetForegroundWindow()
        if hwnd:
            length = user32.GetWindowTextLengthW(hwnd)
            if length > 0:
                buf = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buf, length + 1)
                if buf.value:
                    parts.append(buf.value)
    except Exception:
        pass

    try:
        out = subprocess.check_output(
            ["tasklist", "/FO", "CSV", "/NH"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        )
        parts.append(out)
    except Exception:
        pass

    return "\n".join(parts).lower()


def get_macos_context() -> str:
    """Return frontmost app/window name + process list on macOS."""
    parts: list[str] = []
    try:
        script = 'tell application "System Events" to get name of first application process whose frontmost is true'
        out = subprocess.check_output(
            ["osascript", "-e", script],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        )
        parts.append(out.strip())
    except Exception:
        pass

    try:
        out = subprocess.check_output(
            ["ps", "-eo", "comm="],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        )
        parts.append(out)
    except Exception:
        pass

    return "\n".join(parts).lower()


def get_linux_context() -> str:
    """Return active window title (if xdotool is available) + process list on Linux."""
    parts: list[str] = []
    try:
        out = subprocess.check_output(
            ["xdotool", "getactivewindow", "getwindowname"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=3,
        )
        parts.append(out.strip())
    except Exception:
        pass

    try:
        out = subprocess.check_output(
            ["ps", "-eo", "comm=,args="],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        )
        parts.append(out)
    except Exception:
        pass

    return "\n".join(parts).lower()


def detect_active_tool() -> str:
    system = platform.system().lower()
    if system == "windows":
        haystack = get_windows_context()
    elif system == "darwin":
        haystack = get_macos_context()
    else:
        haystack = get_linux_context()

    for needle, tool_name in TOOL_PATTERNS:
        if needle in haystack:
            return tool_name
    return "Manual"


def send_heartbeat(base_url: str, token: str, active_tool: str) -> Optional[str]:
    endpoint = base_url.rstrip("/") + "/api/heartbeat"
    payload = json.dumps({"active_tool": active_tool}).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
            "User-Agent": "StudioHub-Presence/2.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return f"HTTP {resp.status}"
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return f"HTTP {exc.code}: {body}"
    except Exception as exc:
        return f"Error: {exc}"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="StudioHub V2 lightweight live tool presence watcher"
    )
    parser.add_argument(
        "--url",
        default=os.environ.get("STUDIOHUB_URL", "http://localhost:3000"),
        help="StudioHub V2 base URL (or set STUDIOHUB_URL)",
    )
    parser.add_argument(
        "--token",
        default=os.environ.get("STUDIOHUB_TOKEN", ""),
        help="Personal bearer token from Profile Settings (or set STUDIOHUB_TOKEN)",
    )
    parser.add_argument(
        "--interval",
        type=int,
        default=30,
        help="Heartbeat interval in seconds (default: 30)",
    )
    args = parser.parse_args()

    token = args.token.strip()
    if not token:
        print(
            "Missing personal token. Pass --token YOUR_TOKEN or set STUDIOHUB_TOKEN.",
            file=sys.stderr,
        )
        return 1

    interval = max(10, args.interval)
    print(f"StudioHub Presence Watcher started -> {args.url} (every {interval}s)")
    print("Watching for: Claude CLI, Antigravity, ChatGPT, Roblox Studio (Ctrl+C to stop)")

    try:
        while True:
            tool = detect_active_tool()
            result = send_heartbeat(args.url, token, tool)
            stamp = time.strftime("%H:%M:%S")
            print(f"[{stamp}] tool={tool} -> {result}")
            time.sleep(interval)
    except KeyboardInterrupt:
        print("\nPresence watcher stopped.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
