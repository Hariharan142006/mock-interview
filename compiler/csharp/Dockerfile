FROM mcr.microsoft.com/dotnet/sdk:8.0-alpine

RUN apk add --no-cache python3 \
    && adduser -D -u 10001 sandbox \
    && mkdir -p /home/sandbox/.dotnet /tmp/csapp \
    && chown -R sandbox:sandbox /home/sandbox /tmp/csapp

ENV DOTNET_CLI_HOME=/home/sandbox
ENV DOTNET_NOLOGO=true
ENV DOTNET_SKIP_FIRST_TIME_EXPERIENCE=true
ENV DOTNET_CLI_TELEMETRY_OPTOUT=true

COPY runner.py /usr/local/bin/runner.py
USER sandbox
WORKDIR /sandbox
ENTRYPOINT ["python3", "/usr/local/bin/runner.py"]
