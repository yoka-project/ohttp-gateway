FROM --platform=$BUILDPLATFORM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG TARGETOS TARGETARCH
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags='-s -w' -o /out/ ./cmd/ohttp-gateway

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /out/ohttp-gateway /
ENV LISTEN=:8080
EXPOSE 8080
ENTRYPOINT ["/ohttp-gateway"]
