"""
User-Friendly Cross-Platform Desktop GUI Launcher for the
Bharatiya Jalajeev Atlas — India Aquatic & Riverine Fauna Atlas

Starts an embedded local HTTP server serving atlas/, opens the interactive
Atlas in the default browser, supports dataset/photo refreshing, and exports
static web deployment bundles.

Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
"""

import functools
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk
import webbrowser

ROOT_DIR = Path(__file__).resolve().parent
ATLAS_DIR = ROOT_DIR / "atlas"
DATA_FILE = ATLAS_DIR / "data" / "species_atlas.json"
BUILD_SCRIPT = ROOT_DIR / "scripts" / "build_atlas_dataset.py"
DIST_DIR = ROOT_DIR / "dist"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ReusableHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class AtlasLauncherApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("Bharatiya Jalajeev Atlas — Cross-Platform Launcher")
        self.root.geometry("620x470")
        self.root.resizable(False, False)
        self.root.configure(bg="#042f4b")

        self.server = None
        self.port = 8090
        self.server_thread = None

        self._build_ui()
        self._load_summary()
        self.start_server()

    def _build_ui(self):
        header = tk.Frame(self.root, bg="#075985", pady=16, padx=20)
        header.pack(fill="x")

        tk.Label(
            header,
            text="Bharatiya Jalajeev Atlas",
            font=("Segoe UI", 19, "bold"),
            fg="#ffffff",
            bg="#075985",
        ).pack(anchor="w")

        tk.Label(
            header,
            text="India Aquatic & Riverine Fauna (Fishes, Animals, Reptiles & Amphibians)",
            font=("Segoe UI", 10),
            fg="#bae6fd",
            bg="#075985",
        ).pack(anchor="w", pady=(2, 6))

        tk.Label(
            header,
            text="Concept & Design by K.S. Chandra, 2026  •  kavikondalaschandra@gmail.com",
            font=("Segoe UI", 9, "bold"),
            fg="#fde68a",
            bg="#075985",
        ).pack(anchor="w")

        body = tk.Frame(self.root, bg="#f0f9ff", padx=20, pady=16)
        body.pack(fill="both", expand=True)

        self.stats_var = tk.StringVar(value="Loading Atlas inventory...")
        tk.Label(
            body,
            textvariable=self.stats_var,
            font=("Segoe UI", 10, "bold"),
            fg="#0c4a6e",
            bg="#e0f2fe",
            padx=12,
            pady=10,
            justify="left",
        ).pack(fill="x", pady=(0, 12))

        self.status_var = tk.StringVar(value="Starting local Atlas server...")
        tk.Label(
            body,
            textvariable=self.status_var,
            font=("Segoe UI", 9),
            fg="#0f766e",
            bg="#f0f9ff",
        ).pack(anchor="w", pady=(0, 12))

        btn_style = {"font": ("Segoe UI", 10, "bold"), "bd": 0, "pady": 9, "cursor": "hand2"}

        tk.Button(
            body,
            text="🌊  Launch Interactive Species Atlas in Browser",
            bg="#0284c7",
            fg="#ffffff",
            activebackground="#0369a1",
            command=self.open_atlas,
            **btn_style,
        ).pack(fill="x", pady=4)

        tk.Button(
            body,
            text="🌐  Start Direct Web Deployment Server (0.0.0.0:8080)",
            bg="#0d9488",
            fg="#ffffff",
            activebackground="#0f766e",
            command=self.launch_web_deploy,
            **btn_style,
        ).pack(fill="x", pady=4)

        tk.Button(
            body,
            text="📦  Export Static Web Bundle (dist/ for Netlify / Vercel / GitHub)",
            bg="#7c3aed",
            fg="#ffffff",
            activebackground="#6d28d9",
            command=self.export_dist,
            **btn_style,
        ).pack(fill="x", pady=4)

        tk.Button(
            body,
            text="🔄  Refresh & Verify Species Photos / GBIF Taxonomy",
            bg="#d97706",
            fg="#ffffff",
            activebackground="#b45309",
            command=self.refresh_dataset,
            **btn_style,
        ).pack(fill="x", pady=4)

        footer = tk.Frame(body, bg="#f0f9ff")
        footer.pack(fill="x", pady=(14, 0))
        tk.Label(
            footer,
            text="Sources: ZSI • IIFM • WIHG • MoEFCC • FSI • ICFRE • State Forest Depts • Gazetteers • GBIF",
            font=("Segoe UI", 8),
            fg="#475569",
            bg="#f0f9ff",
        ).pack(side="left")

        tk.Button(
            footer,
            text="Exit",
            command=self.on_close,
            font=("Segoe UI", 9),
            bg="#e2e8f0",
            fg="#0f172a",
            bd=0,
            padx=12,
            pady=4,
        ).pack(side="right")

    def _load_summary(self):
        if DATA_FILE.exists():
            try:
                data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
                meta = data.get("meta", {})
                self.stats_var.set(
                    f"Cataloged Species: {meta.get('total_species', 0)}   •   "
                    f"Cached Photos: {meta.get('cached_photos', 0)}   •   "
                    f"States & UTs: {meta.get('states_uts_covered', 36)}/36\n"
                    f"Includes Himalayas, Andaman & Nicobar Islands, Lakshadweep + ESRI Satellite Map"
                )
                return
            except Exception:
                pass
        self.stats_var.set("Dataset not yet built. Click 'Refresh & Verify' to generate.")

    def start_server(self):
        handler = functools.partial(QuietHandler, directory=str(ATLAS_DIR))
        for candidate_port in range(8090, 8110):
            try:
                self.server = ReusableHTTPServer(("127.0.0.1", candidate_port), handler)
                self.port = candidate_port
                break
            except OSError:
                continue
        if not self.server:
            self.server = ReusableHTTPServer(("127.0.0.1", 0), handler)
            self.port = self.server.server_address[1]

        self.server_thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.server_thread.start()
        self.status_var.set(f"✅ Local Atlas Server Running at http://127.0.0.1:{self.port}/")

    def open_atlas(self):
        webbrowser.open(f"http://127.0.0.1:{self.port}/")

    def launch_web_deploy(self):
        script = ROOT_DIR / "web_deploy_launcher.py"
        if sys.platform.startswith("win"):
            subprocess.Popen(["cmd", "/k", sys.executable, str(script)])
        else:
            subprocess.Popen([sys.executable, str(script)])
        messagebox.showinfo(
            "Web Deployment Server Launched",
            "Direct Web Deployment Server started on 0.0.0.0:8080 (with /healthz and LAN/PaaS support).",
        )

    def export_dist(self):
        if DIST_DIR.exists():
            shutil.rmtree(DIST_DIR)
        shutil.copytree(ATLAS_DIR, DIST_DIR)
        messagebox.showinfo(
            "Static Bundle Exported",
            f"Ready-to-deploy static web bundle created at:\n{DIST_DIR}\n\nUpload directly to Netlify Drop, Vercel, Cloudflare Pages, or GitHub Pages.",
        )

    def refresh_dataset(self):
        self.status_var.set("⏳ Refreshing photos & GBIF taxonomy in background...")

        def worker():
            proc = subprocess.run(
                [sys.executable, str(BUILD_SCRIPT), "--workers", "12"],
                capture_output=True,
                text=True,
            )
            def done():
                if proc.returncode == 0:
                    self._load_summary()
                    self.status_var.set(f"✅ Dataset refreshed! Server running at http://127.0.0.1:{self.port}/")
                    messagebox.showinfo("Refresh Complete", "Dataset & photo cache updated successfully.")
                else:
                    self.status_var.set("⚠️ Refresh encountered an issue.")
                    messagebox.showerror("Refresh Error", proc.stderr or proc.stdout)
            self.root.after(0, done)

        threading.Thread(target=worker, daemon=True).start()

    def on_close(self):
        if self.server:
            try:
                self.server.shutdown()
                self.server.server_close()
            except Exception:
                pass
        self.root.destroy()


def main():
    if "--cli" in sys.argv:
        handler = functools.partial(QuietHandler, directory=str(ATLAS_DIR))
        server = ReusableHTTPServer(("127.0.0.1", 8090), handler)
        print("Serving Bharatiya Jalajeev Atlas at http://127.0.0.1:8090/")
        webbrowser.open("http://127.0.0.1:8090/")
        server.serve_forever()
        return

    root = tk.Tk()
    app = AtlasLauncherApp(root)
    root.protocol("WM_DELETE_WINDOW", app.on_close)
    root.mainloop()


if __name__ == "__main__":
    main()
