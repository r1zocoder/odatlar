# Odatlar — Windows uchun kichik mahalliy server.
# Ishga tushirish: python serve.py  (yoki start-windows.bat ni bosing)
import http.server
import os
import socket
import socketserver
import threading
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
    }

    def end_headers(self):
        # Yangilanishlar darhol ko‘rinsin (service worker network-first ishlaydi)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format, *args):  # Konsolni tozalab turish uchun
        pass


def find_port(start=8765):
    for port in range(start, start + 25):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return start


def main():
    port = find_port()
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", port), Handler) as httpd:
        httpd.daemon_threads = True
        url = f"http://127.0.0.1:{port}/"
        print("=" * 52)
        print("  ODATLAR ilovasi ishga tushdi")
        print(f"  Manzil: {url}")
        print("  Brauzer avtomatik ochiladi.")
        print("  To'xtatish uchun bu oynani yoping yoki Ctrl+C bosing.")
        print("=" * 52)
        threading.Timer(0.7, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer to'xtatildi.")


if __name__ == "__main__":
    main()
