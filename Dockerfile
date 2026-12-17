# Web test Phòng Kinh doanh: Node (Next.js) + Python (tính và xuất báo phí Word)
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip python3-lxml python3-docx \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Chế độ thử (CSDL giả .thu-db.json): phải đặt trước khi build vì Next đọc lúc build
ENV NEXT_PUBLIC_CHE_DO_THU=1 PYTHON=python3 NODE_ENV=production
RUN npm run build
CMD ["sh", "-c", "npx next start -p ${PORT:-3500} -H 0.0.0.0"]
