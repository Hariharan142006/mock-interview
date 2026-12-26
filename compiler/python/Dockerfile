FROM python:3.12-alpine

RUN adduser -D -u 10001 sandbox

COPY runner.py /usr/local/bin/runner.py
USER sandbox
WORKDIR /sandbox
ENTRYPOINT ["python3", "/usr/local/bin/runner.py"]
