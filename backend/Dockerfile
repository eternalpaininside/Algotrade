FROM golang:1.27-bookworm

WORKDIR /app

COPY . .

RUN go mod download
RUN go build -o /app/exe ./backend/cmd

CMD ["/app/exe"]
