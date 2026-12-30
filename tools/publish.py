"""Sends dist/nitido.xpi to addons.thunderbird.net for review.

Usage: python3 tools/publish.py, with ATN_KEY and ATN_SECRET in the environment. The release workflow runs it.
The key is made at https://addons.thunderbird.net/developers/addon/api/key/ and belongs in the secrets of the repository.
"""
import base64, hashlib, hmac, json, os, pathlib, sys, time, urllib.error, urllib.request, uuid

root = pathlib.Path(__file__).resolve().parent.parent
manifest = json.loads((root / "src/manifest.json").read_text("utf-8"))
address = f"https://addons.thunderbird.net/api/v4/addons/{manifest['browser_specific_settings']['gecko']['id']}/versions/{manifest['version']}/"


def token(key, secret):
    """A signed pass for a single request."""
    encode = lambda data: base64.urlsafe_b64encode(data).rstrip(b"=")
    now = int(time.time())
    claims = {"iss": key, "jti": uuid.uuid4().hex, "iat": now, "exp": now + 240}
    text = b".".join(encode(json.dumps(part).encode()) for part in ({"alg": "HS256", "typ": "JWT"}, claims))
    return (text + b"." + encode(hmac.new(secret.encode(), text, hashlib.sha256).digest())).decode()


def upload(package):
    """The body and the type of a form with the package and the public channel."""
    line = uuid.uuid4().hex
    body = (
        f'--{line}\r\nContent-Disposition: form-data; name="channel"\r\n\r\nlisted\r\n'
        f'--{line}\r\nContent-Disposition: form-data; name="upload"; filename="{package.name}"\r\n'
        "Content-Type: application/x-xpinstall\r\n\r\n"
    ).encode() + package.read_bytes() + f"\r\n--{line}--\r\n".encode()
    return body, f"multipart/form-data; boundary={line}"


def main():
    key, secret = os.environ.get("ATN_KEY"), os.environ.get("ATN_SECRET")
    if not key or not secret:
        sys.exit("::error::Not sent to the store: the secrets ATN_KEY and ATN_SECRET are missing.")
    body, kind = upload(root / "dist/nitido.xpi")
    headers = {"Authorization": f"JWT {token(key, secret)}", "Content-Type": kind, "User-Agent": "nitido-release"}
    try:
        with urllib.request.urlopen(urllib.request.Request(address, body, headers, method="PUT"), timeout=120) as answer:
            print(f"Version {manifest['version']} sent for review ({answer.status}).")
    except urllib.error.HTTPError as error:
        sys.exit(f"The store refused version {manifest['version']} ({error.code}): {error.read().decode('utf-8', 'replace')[:2000]}")


if __name__ == "__main__":
    main()
