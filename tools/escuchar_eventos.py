#!/usr/bin/env python3
"""Monitor WSS de lectura: no reserva control ni envía movimientos."""
import argparse
import asyncio
from datetime import datetime
from getpass import getpass
import json
import ssl
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import websockets
from websockets.exceptions import WebSocketException

API = "https://34.194.45.28"


def request(path, body=None, token=None):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(API + path, data=json.dumps(body or {}).encode(), headers=headers,
                  method="POST")
    try:
        with urlopen(req, timeout=20, context=ssl.create_default_context()) as response:
            return json.load(response)
    except HTTPError as error:
        raise RuntimeError("API HTTP 422: los datos de login no cumplen el formato requerido; revisa correo y contraseña." if error.code == 422 else f"API HTTP {error.code}: revisa credenciales y permisos.") from None
    except URLError:
        raise RuntimeError("No se pudo conectar con HTTPS válido. Revisa servidor, red y certificado.") from None


def show(event):
    # Nunca imprimir credenciales aunque llegasen en un mensaje inesperado.
    def clean(value):
        if isinstance(value, dict):
            return {k: ("[oculto]" if any(s in k.lower() for s in
                    ("token", "password", "contrase", "secret")) else clean(v))
                    for k, v in value.items()}
        if isinstance(value, list):
            return [clean(v) for v in value]
        return value
    print(f"\n[{datetime.now().astimezone().isoformat(timespec='seconds')}]", flush=True)
    print(json.dumps(clean(event), ensure_ascii=False, indent=2), flush=True)


async def listen(unit, token):
    url = API.replace("https://", "wss://") + f"/ws/vehiculos/{unit}"
    print(f"Conectando a {url}", flush=True)
    async with websockets.connect(url, open_timeout=20, close_timeout=5,
                                  ping_interval=15, ping_timeout=20) as socket:
        await socket.send(json.dumps({"tipo": "autenticar", "token": token}))
        try:
            first = json.loads(await asyncio.wait_for(socket.recv(), timeout=20))
        except (ValueError, asyncio.TimeoutError):
            raise RuntimeError("No se recibió una autorización WSS válida.") from None
        if first.get("tipo") != "estado_inicial" or int(first.get("id_vehiculo", -1)) != unit:
            raise RuntimeError("El canal no autorizó la unidad solicitada.")
        print("Canal autorizado. Sólo escucha; Ctrl+C para salir.", flush=True)
        print("El estado inicial es una consulta, no una orden nueva.", flush=True)
        show(first)
        async for raw in socket:
            try:
                event = json.loads(raw)
            except ValueError:
                print("Mensaje no JSON omitido.", flush=True)
                continue
            if event.get("tipo") == "error":
                raise RuntimeError("El servidor rechazó la sesión del canal.")
            show(event)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unidad", type=int, default=25)
    parser.add_argument("--correo", default="comprador.prueba@example.com")
    args = parser.parse_args()
    if args.unidad < 1:
        parser.error("La unidad debe ser positiva.")
    token = None
    try:
        print(f"Cuenta: {args.correo} · unidad: {args.unidad}")
        data = request("/auth/login", {"correo": args.correo,
                                      "password": getpass("Contraseña (oculta): ")})
        token = data.get("access_token")
        if not isinstance(token, str) or not token:
            raise RuntimeError("El login no devolvió un token válido.")
        asyncio.run(listen(args.unidad, token))
    except KeyboardInterrupt:
        print("\nEscucha finalizada.")
    except (RuntimeError, OSError, ValueError, WebSocketException) as error:
        print(f"Monitor detenido: {error}")
        return 1
    finally:
        if token:
            try:
                request("/auth/logout", token=token)
                print("Sesión del monitor cerrada.")
            except RuntimeError:
                print("No se pudo confirmar el cierre de la sesión del monitor.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
