# Build stage
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

# Copy project file first for Docker layer caching
COPY Backend.csproj ./
RUN dotnet restore Backend.csproj

# Copy source and publish Release build
COPY . ./
RUN dotnet publish Backend.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app

# Ensure Asia/Kuala_Lumpur timezone data is available for TimeZoneInfo
ENV TZ=Asia/Kuala_Lumpur
RUN if [ ! -f /usr/share/zoneinfo/Asia/Kuala_Lumpur ]; then \
        apt-get update && \
        apt-get install -y --no-install-recommends tzdata && \
        rm -rf /var/lib/apt/lists/*; \
    fi

# Container Apps terminates TLS at ingress; listen on HTTP port 8080 as non-root
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080

COPY --from=build --chown=app:app /app/publish ./
USER app

ENTRYPOINT ["dotnet", "Backend.dll"]
