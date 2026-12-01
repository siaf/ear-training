"""Serves site/ for the browser tests, like `python3 -m http.server --directory site`.

The stock server queues only 5 waiting connections. Parallel tests ask for more than that
(each tool page loads React, ReactDOM and Tone from /vendor/), and the extra connections
were dropped, so a page would randomly fail with "React is not defined". Cloudflare has no
such limit; this only keeps the tests honest.
"""
import functools
import http.server
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256


def main() -> None:
    port = int(sys.argv[1])
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="site")
    with Server(("", port), handler) as httpd:
        httpd.serve_forever()


if __name__ == "__main__":
    main()
