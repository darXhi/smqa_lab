# Boonese Gaming – QA & Performance Project (COSC6102)

Boonese Gaming adalah marketplace key game digital berbasis **NestJS + SQLite**. Project ini menguji
dan memonitor aplikasi tersebut sesuai soal AOL Software Metrics and Quality Assurance:

| Task | Tool | File |
|---|---|---|
| 1. Unit Testing | Jest + Supertest | `src/transactions/transactions.spec.ts` |
| 2. Load Testing | Grafana k6 | `test-load.js` |
| 3. Telemetry Metrics | prom-client + Prometheus | `src/metrics/`, `prometheus.yml` |
| 4. Dashboard | Grafana OSS | `boonese-gaming-dashboard.json` |

## Struktur Project

```
boonese-gamestore/
├── test-load.js                   # Script load test k6 (Task 2)
├── boonese-gaming-dashboard.json  # Export dashboard Grafana (Task 4)
├── prometheus.yml                 # Konfigurasi scrape Prometheus (Task 3)
├── package.json
├── docker-compose.yml             # (Opsional) Prometheus + Grafana + k6 via Docker
├── docker/                        # (Opsional) Config khusus Docker
│   ├── prometheus.yml
│   └── grafana/provisioning/datasources/datasource.yml
└── src/
    ├── transactions/transactions.spec.ts  # Unit test Jest (Task 1)
    ├── metrics/                           # Endpoint /metrics (Task 3)
    └── ...                                # Source code aplikasi
```

## Software

NodeJS 22.16.0, NestJS 11.0.12, Grafana k6 2.0.0, Prometheus 3.12.0, Grafana OSS 13.0.2,
Google Chrome. Library tambahan: `prom-client` (untuk endpoint `/metrics`).

---

## Langkah Umum (wajib, untuk kedua cara)

Semua perintah dijalankan dari root folder project.

### 1. Install dependency

```bash
npm install
```

### 2. Task 1 – Unit Testing (Jest)

```bash
npm run test
```

Hasil yang diharapkan: semua test **passed**. Test memakai database SQLite in-memory yang di-seed ulang
setiap test, sehingga file `boonese-gamestore.sqlite` tidak ikut berubah.

| Skenario | Request | Ekspektasi |
|---|---|---|
| A. Successful Purchase | `POST /transactions/purchase` `{ userId: 2, gameId: 1 }` | 201, `key` ada di response, status key di DB = `SOLD` |
| B. Out of Stock | Request yang sama setelah semua key game 1 di-set `SOLD` | 400, jumlah baris tabel `transactions` tidak bertambah |
| C. Not Found Game | `GET /games/9999` (dan purchase game 9999) | 404 |

### 3. Jalankan aplikasi

Buka terminal baru dan biarkan tetap berjalan:

```bash
npm run start:dev
```

- Aplikasi: http://localhost:3030
- Raw metrics Prometheus: http://localhost:3030/metrics

Setelah aplikasi berjalan, lanjutkan dengan **salah satu** cara di bawah: **Cara A (tanpa Docker)**
atau **Cara B (dengan Docker)**.

---

## Cara A – Tanpa Docker (Prometheus, Grafana, k6 di-install di komputer)

Pastikan `prometheus`, `k6`, dan Grafana sudah ter-install. Di Windows, jika perintah `prometheus` / `k6`
tidak dikenali, panggil dengan path lengkap ke file `.exe`-nya (contoh:
`& "C:\prometheus-3.12.0.windows-amd64\prometheus.exe" ...`) atau tambahkan foldernya ke PATH.

### A1. Task 3 – Prometheus

```bash
prometheus --config.file=prometheus.yml
```

- Prometheus UI: http://localhost:9090
- Cek http://localhost:9090/targets → job `boonese-gaming` harus **UP**
- Scrape interval: **5 detik**, target `localhost:3030/metrics`

### A2. Task 2 – Load Testing (k6)

```bash
k6 run test-load.js
```

### A3. Task 4 – Grafana

1. Jalankan Grafana, lalu buka http://localhost:3000 (default login `admin` / `admin`).
2. **Connections → Data sources → Add data source → Prometheus**, URL `http://localhost:9090`
   → **Save & test**.
3. **Dashboards → New → Import** → upload `boonese-gaming-dashboard.json` → pilih data source
   Prometheus → **Import**.

---

## Cara B – Dengan Docker (tanpa install Prometheus, Grafana, k6)

Membutuhkan **Docker Desktop** yang sudah menyala. Aplikasi NestJS tetap dijalankan di komputer
(`npm run start:dev`, langkah 3). Docker hanya menjalankan Prometheus, Grafana, dan k6 dengan versi
yang sama seperti soal.

### B1. Task 3 – Prometheus (+ Grafana)

```bash
docker compose up -d
```

Perintah ini berjalan di background, jadi URL tidak tercetak di terminal. Gunakan URL berikut:

- Prometheus UI: http://localhost:9090 → cek `/targets`, job `boonese-gaming` harus **UP**
- Grafana: http://localhost:3000 (login `admin` / `admin`)

> Di dalam container, `localhost` berarti container itu sendiri. Karena itu Prometheus versi Docker
> memakai `docker/prometheus.yml` dengan target `host.docker.internal:3030`. Isinya sama dengan
> `prometheus.yml` di root (scrape interval 5 detik). Jika salah satu diubah, ubah juga yang lain.

### B2. Task 2 – Load Testing (k6)

```bash
docker compose run --rm k6
```

### B3. Task 4 – Grafana

Grafana sudah otomatis terhubung ke Prometheus (data source **Prometheus**).

1. Buka http://localhost:3000 dan login `admin` / `admin`.
2. **Dashboards → New → Import** → upload `boonese-gaming-dashboard.json` → pilih data source
   **Prometheus** → **Import**.

### Perintah Docker lain

```bash
docker compose ps                    # lihat container & port yang berjalan
docker compose logs -f prometheus    # lihat log Prometheus (Ctrl+C untuk keluar)
docker compose restart prometheus    # setelah mengubah docker/prometheus.yml
docker compose down                  # matikan semua container
```

---

## Detail Task 2 – Load Testing (`test-load.js`)

| Bagian | Konfigurasi |
|---|---|
| Stages | 0 → 50 VUs (15s), tahan 50 VUs (30s), 50 → 0 VUs (15s) |
| Thresholds | `http_req_duration: p(95)<250` (ms), `http_req_failed: rate<0.02` |
| Skenario | Setiap VU memanggil `GET /games`, lalu `sleep(0.5)` |

Hasil yang diharapkan: kedua threshold bertanda ✓ di bagian **THRESHOLDS** pada output k6.

## Detail Task 3 – Metric Service

`src/metrics/metrics.service.ts` memakai `prom-client` untuk mengumpulkan default metrics Node.js
dan `metrics.controller.ts` mengeksposnya di `GET /metrics`. Metrics yang dipakai dashboard:

- `process_resident_memory_bytes`: penggunaan memori
- `process_start_time_seconds`: waktu proses dimulai (untuk uptime)
- `process_cpu_seconds_total`: total waktu CPU yang dipakai proses

## Detail Task 4 – Panel Dashboard

| Panel | Visualisasi | Query PromQL | Unit |
|---|---|---|---|
| Memory Usage | Gauge | `process_resident_memory_bytes / 1024 / 1024` | MB |
| Process Uptime | Stat | `time() - process_start_time_seconds` | durasi (hari, jam, menit, detik) |
| System CPU Usage | Time series | `rate(process_cpu_seconds_total[1m]) * 100` | % |

Tips: jalankan k6 sambil membuka dashboard agar grafik CPU dan memori terlihat bergerak.
