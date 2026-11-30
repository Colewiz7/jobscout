import socket

from .audit import AuditLog
from .bridge import Bridge
from .config import Config
from .ratelimit import RateLimiter

INSTRUCTIONS = "JobSeer inbox and tracker actions. Every result names the target server it ran against."


def _remote_server(http: dict, port: int, **kwargs):
    """An MCPServer that always serves HTTP with the bridge's options.

    mcp 2 moved transport settings (path, stateless and JSON mode, body limit,
    host allowlist) off the constructor and onto run() and
    streamable_http_app(). A bare streamable_http_app() would come up without
    the allowlist, so this server fills them in on every path that builds the
    app.
    """
    from mcp.server.mcpserver import MCPServer

    class RemoteServer(MCPServer):
        def streamable_http_app(self, **overrides):
            return super().streamable_http_app(**{**self.http_options, **overrides})

        def run(self, transport="stdio", **overrides):
            if transport == "streamable-http":
                overrides = {**self.http_options, "port": self.http_port, **overrides}
            return super().run(transport, **overrides)

    server = RemoteServer(**kwargs)
    server.http_options = dict(http)
    server.http_port = port
    return server


def build(config: Config, client=None, confirms=None):
    from mcp.server.mcpserver import MCPServer

    bridge = Bridge(config, client, confirms)
    server = MCPServer("jobseer", instructions=INSTRUCTIONS, log_level="WARNING")
    bridge.register(server)
    return server, bridge


def build_remote(config: Config, settings, client=None, confirms=None, keys=None):
    from mcp.server.auth.settings import AuthSettings
    from mcp.server.transport_security import TransportSecuritySettings
    from starlette.responses import PlainTextResponse

    from .auth import JwtVerifier, KeySet

    verifier = JwtVerifier(issuer=settings.issuer, audience=settings.audience, subject=settings.subject, scope=settings.scope, keys=keys or KeySet(settings.jwks_url))
    limit = RateLimiter(settings.rate_limit, settings.rate_window) if settings.rate_limit else None
    audit = AuditLog(settings.audit_log, config.scrub) if settings.audit_log else None
    bridge = Bridge(config, client, confirms, selection=settings.tools, limiter=limit, remote=True, audit=audit, resolver=socket.getaddrinfo)
    http = {
        "host": settings.host,
        "streamable_http_path": "/mcp",
        "stateless_http": True,
        "json_response": True,
        "max_request_body_size": settings.max_body,
        "transport_security": TransportSecuritySettings(enable_dns_rebinding_protection=True, allowed_hosts=list(settings.allowed_hosts), allowed_origins=list(settings.allowed_origins)),
    }
    server = _remote_server(
        http,
        settings.port,
        name="jobseer",
        instructions=INSTRUCTIONS,
        log_level="WARNING",
        token_verifier=verifier,
        auth=AuthSettings(issuer_url=settings.issuer, resource_server_url=settings.public_url, required_scopes=[settings.scope], validate_token_resource=False),
    )

    @server.custom_route("/healthz", methods=["GET"])
    async def healthz(request):
        return PlainTextResponse("ok")

    bridge.register(server)
    return server, bridge
