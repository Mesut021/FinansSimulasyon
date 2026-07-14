"""
Grid Trading Simülatör - Yerel Proxy Sunucu
=============================================
Yahoo Finance API isteklerini proxy üzerinden geçirerek CORS
ve SSL kısıtlamalarını (kurumsal ağ filtreleri) aşar.

Kullanım:
    python server.py
    Tarayıcıda http://localhost:8080
"""

import http.server
import json
import urllib.request
import urllib.error
import ssl
import os
import sys
from typing import Dict, Any

PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

# SSL bypass (kurumsal ağ filtresi için zorunlu)
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE

try:
    import urllib3
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
except ImportError:
    pass


class Handler(http.server.SimpleHTTPRequestHandler):
    """Statik dosyaları sunan ve /api/ isteklerini Yahoo Finance'e yönlendiren Handler"""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        """Statik dosya isteklerini (HTML, CSS, JS) işler."""
        super().do_GET()

    def do_POST(self):
        """API isteklerini ilgili yönlendiriciye iletir."""
        if self.path.startswith('/api/yahoo'):
            self._proxy_yahoo()
        else:
            self.send_error(404)

    def do_OPTIONS(self):
        """CORS ön uçuş (preflight) isteklerini yanıtlar."""
        self.send_response(200)
        self._cors()
        self.end_headers()

    def _get_post_params(self) -> Dict[str, Any]:
        """POST isteğinin gövdesindeki JSON verisini okur ve ayrıştırır."""
        length = int(self.headers.get('Content-Length', 0))
        if not length:
            return {}
        body = self.rfile.read(length)
        try:
            return json.loads(body.decode('utf-8'))
        except json.JSONDecodeError:
            return {}

    def _proxy_yahoo(self):
        """İstemciden gelen verileri okuyup Yahoo Finance API'sine istek atar."""
        try:
            params = self._get_post_params()

            # Sabit olarak SI=F (Gümüş Vadeli) kullanıyoruz.
            symbol = 'SI=F'
            interval = params.get('interval', '1h')
            start_time = int(params.get('startTime', 0) / 1000)
            end_time = int(params.get('endTime', 0) / 1000)

            # Yahoo Finance çözünürlük haritalaması
            # Arayüzden gelen 4h, Yahoo'da desteklenmediği için 1h olarak çekip JS tarafında birleştiriyoruz.
            y_interval = interval if interval != '4h' else '1h'

            url = (
                f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
                f"?period1={start_time}&period2={end_time}&interval={y_interval}"
            )

            req = urllib.request.Request(
                url,
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'},
                method='GET'
            )

            with urllib.request.urlopen(req, context=CTX, timeout=30) as resp:
                data = resp.read()

            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self._cors()
            self.end_headers()
            self.wfile.write(data)

        except urllib.error.HTTPError as e:
            error_details = e.read().decode('utf-8', errors='replace')[:300] if e.fp else ''
            self._err(e.code, f'Yahoo Finance hatası ({e.code}): {error_details}')
        except urllib.error.URLError as e:
            self._err(502, f'Bağlantı hatası (Gateway): {e.reason}')
        except Exception as e:
            self._err(500, f'Dahili Sunucu Hatası: {str(e)}')

    def _err(self, code: int, msg: str):
        """JSON formatında hata mesajı döndürür."""
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self._cors()
        self.end_headers()
        self.wfile.write(json.dumps({'error': msg}, ensure_ascii=False).encode('utf-8'))

    def _cors(self):
        """Cross-Origin isteklerine izin vermek için gerekli başlıkları ekler."""
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def log_message(self, format: str, *args):
        """Sadece API isteklerini konsola loglar."""
        path = str(args[0]) if args else ''
        if '/api/' in path:
            sys.stderr.write(f"  → {path}\n")


if __name__ == '__main__':
    os.chdir(DIRECTORY)
    print("\n  [*] Grid Trading Simulasyon Sunucusu (Sadece Yahoo Finance Gümüş)")
    print(f"  [>] Çalışıyor: http://localhost:{PORT}")
    print("  [!] Durdurmak icin Ctrl+C\n")

    try:
        httpd = http.server.HTTPServer(('', PORT), Handler)
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatıldı.")
        httpd.server_close()
    except OSError as e:
        if '10048' in str(e) or 'already in use' in str(e):
            print(f"\n❌ Port {PORT} zaten kullanımda! Lütfen önce diğer sunucuyu kapatın.")
        else:
            raise
