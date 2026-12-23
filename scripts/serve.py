#!/usr/bin/env python3
"""
零依赖本地局域网启动脚本
运行后可直接用同一 Wi-Fi 下的手机浏览器打开访问，并支持「添加到主屏幕」离线畅玩。
"""

import http.server
import os
import socket
import socketserver
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


import subprocess


def get_lan_ip() -> str:
    # 优先读取 Wi-Fi / 局域网私有网段（避开代理 TUN 虚拟网卡 198.18.x.x）
    for iface in ("en0", "en1", "en2"):
        try:
            ip = subprocess.check_output(
                ["ipconfig", "getifaddr", iface], stderr=subprocess.DEVNULL, text=True
            ).strip()
            if ip and not ip.startswith("127.") and not ip.startswith("198.18."):
                return ip
        except Exception:
            pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class WhoruHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".json": "application/json; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    os.chdir(ROOT_DIR)
    lan_ip = get_lan_ip()

    with ReusableTCPServer(("0.0.0.0", DEFAULT_PORT), WhoruHandler) as httpd:
        print("\n" + "=" * 54)
        print("  🕵️  谁是卧底（WhoRU）手机同屏版已启动！")
        print("=" * 54)
        print(f"  💻 本机预览： http://localhost:{DEFAULT_PORT}")
        print(f"  📱 手机访问： http://{lan_ip}:{DEFAULT_PORT}")
        print("-" * 54)
        print("  提示：确保手机与电脑连在同一 Wi-Fi，用手机浏览器打开上方地址。")
        print("        iPhone Safari 点「分享 → 添加到主屏幕」即可离线当 App 用！")
        print("  按 Ctrl+C 停止服务。\n")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务已停止。")


if __name__ == "__main__":
    main()
