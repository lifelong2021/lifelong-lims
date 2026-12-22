import sys, io, secrets
from pypdf import PdfReader, PdfWriter
password = sys.stdin.buffer.readline().decode('utf-8').rstrip('\n')
reader = PdfReader(io.BytesIO(sys.stdin.buffer.read()))
writer = PdfWriter(clone_from=reader)
writer.encrypt(password, secrets.token_urlsafe(36), algorithm="AES-256")
output = io.BytesIO()
writer.write(output)
data = output.getvalue()
check = PdfReader(io.BytesIO(data))
if not check.is_encrypted or not check.decrypt(password) or len(check.pages) != len(reader.pages):
    raise RuntimeError('PDF validation failed')
sys.stdout.buffer.write(data)
