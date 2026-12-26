FROM eclipse-temurin:21-jdk-alpine

RUN apk add --no-cache python3 \
    && adduser -D -u 10001 sandbox

COPY runner.py /usr/local/bin/runner.py
USER sandbox
WORKDIR /sandbox
ENTRYPOINT ["python3", "/usr/local/bin/runner.py"]
