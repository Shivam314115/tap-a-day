import io
from weasyprint import HTML
from weasyprint.urls import URLFetcher


class LocalOnlyURLFetcher(URLFetcher):
    """
    Blocks all external network fetches during PDF rendering. Only inline data: URIs
    are allowed so untrusted HTML can never trigger SSRF or phone-home requests.
    """

    def fetch(self, url: str, headers=None):
        if not url.startswith("data:"):
            raise ValueError(f"Blocked external URL in PDF renderer: {url}")
        return super().fetch(url, headers=headers)


def render_html_to_pdf_bytes(html_content: str) -> bytes:
    """
    Renders sanitized HTML+CSS into a crisp A5 vector PDF in memory (zero disk retention).
    """
    buffer = io.BytesIO()
    HTML(string=html_content, url_fetcher=LocalOnlyURLFetcher()).write_pdf(buffer)
    return buffer.getvalue()
