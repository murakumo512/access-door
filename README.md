# Centralized Door Access Control (ESP32 + Docker / Portainer + NFS)

Sistem kontrol akses pintu terpusat berbasis **ESP32 (CP2102 / ESP32-S3)**, **Web Dashboard (Node.js + Express + SSE)**, **Docker / Portainer**, **Face Recognition**, dan **Aplikasi Android**.

---

## Daftar Isi
1. [Arsitektur & Jawaban Cepat: 1 PC Proxmox Perlu NFS atau Tidak?](#1-arsitektur--jawaban-cepat-1-pc-proxmox-perlu-nfs-atau-tidak)
2. [Perbandingan 3 Skenario Deployment](#2-perbandingan-3-skenario-deployment)
3. [Skenario 1: 1 PC Proxmox — 1 VM Docker + Portainer (Tanpa NFS / Bind Mount Lokal)](#3-skenario-1-1-pc-proxmox--1-vm-docker--portainer-tanpa-nfs)
4. [Skenario 2: 1 Baremetal Proxmox — Portainer + NFS di Mesin yang Sama](#4-skenario-2-1-baremetal-proxmox--portainer--nfs-di-mesin-yang-sama)
   - [Opsi 2A: Gabung di 1 VM yang Sama (Docker + Portainer + NFS Server)](#opsi-2a-gabung-di-1-vm-yang-sama-docker--portainer--nfs-server)
   - [Opsi 2B: Pisah LXC/VM NFS + VM Docker di 1 PC Proxmox (Direkomendasikan)](#opsi-2b-pisah-lxcvm-nfs--vm-docker-di-1-pc-proxmox-direkomendasikan)
5. [Skenario 3: NFS Server Terpisah (Dedicated NAS / VM) + Portainer & Docker Swarm](#5-skenario-3-nfs-server-terpisah-dedicated-nas--vm--portainer--docker-swarm)
6. [Setup HTTPS (Wajib untuk Kamera Face Unlock)](#6-setup-https-wajib-untuk-kamera-face-unlock)
7. [Konfigurasi Hardware & Firmware ESP32](#7-konfigurasi-hardware--firmware-esp32)
8. [Troubleshooting NFS & Portainer](#8-troubleshooting-nfs--portainer)

---

## 1. Arsitektur & Jawaban Cepat: 1 PC Proxmox Perlu NFS atau Tidak?

Banyak yang bingung saat hanya punya **1 PC fisik (baremetal)** yang baru diinstall **Proxmox**:
> *"Kalau saya bikin 1 VM lalu install Portainer dan NFS di situ langsung bisa nggak? Atau harus bikin 1 VM lagi untuk NFS?"*

**Jawaban singkatnya:**
1. **Kalau cuma pakai 1 VM Docker/Portainer (Single Node):** **Sebenarnya TIDAK perlu NFS sama sekali!** Langsung pakai **Bind Mount / Local Volume** di VM itu sendiri (`/opt/access-door/data:/app/data`). Lebih cepat, lebih simpel, dan bebas masalah jaringan.
2. **Apakah BISA install Portainer + NFS langsung di 1 VM yang sama?** **BISA!** Tidak bentrok sama sekali. Ini berguna kalau sekarang baru 1 VM, tapi suatu saat nanti kamu mau menambah VM Docker ke-2 di Proxmox yang sama untuk belajar/pakai **Docker Swarm**.
3. **Mana yang paling rapi untuk 1 PC Proxmox jika tetap mau pakai NFS?** Buat **1 LXC ringan** (Debian/Ubuntu, RAM 512MB, 1 vCPU) khusus untuk **NFS Server**, dan **1 VM Ubuntu** untuk **Docker + Portainer**. Kalau suatu saat VM Docker error atau di-reinstall, data database pintu (`db.json`) di LXC NFS tetap aman 100%!

---

## 2. Perbandingan 3 Skenario Deployment

| Skenario | Jumlah VM / Server | Butuh NFS? | Cocok Untuk | Tingkat Kesulitan |
| :--- | :--- | :---: | :--- | :--- |
| **1. Single VM (Bind Mount)** | 1 VM Ubuntu | Tidak | 1 PC Proxmox, pemakaian rumahan/kantor kecil (1 node) | Mudah |
| **2A. 1 VM Gabung (Portainer + NFS)** | 1 VM Ubuntu | Ya (lokal) | 1 PC Proxmox, persiapan tambah worker node nanti | Menengah |
| **2B. 1 Baremetal (LXC NFS + VM Docker)** | 1 LXC + 1 VM (di 1 Proxmox) | Ya | 1 PC Proxmox, data terpisah aman saat VM Docker di-reset | Menengah (Rekomendasi) |
| **3. NFS Terpisah + Docker Swarm** | 1 NFS/NAS + 2–3 VM Swarm | Ya (Wajib) | Produksi / High Availability / failover antar node | Lanjutan |

---

## 3. Skenario 1: 1 PC Proxmox — 1 VM Docker + Portainer (Tanpa NFS)

Gunakan cara ini jika kamu hanya menjalankan **1 VM Ubuntu** di Proxmox dan ingin setup tercepat & paling stabil.

### Langkah 1: Buat VM Ubuntu Server di Proxmox
- OS: **Ubuntu Server 24.04 LTS**
- Spec minimal: **2 vCPU, 2–4 GB RAM, 32 GB Disk**
- Network: Bridge `vmbr0` dengan **IP Statis** (contoh: `192.168.100.100`).

### Langkah 2: Install Docker & Portainer di VM Ubuntu
SSH ke VM Ubuntu (`ssh user@192.168.100.100`), lalu jalankan:
```bash
# 1. Update sistem & install Docker
sudo apt update && sudo apt upgrade -y
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# 2. Install Portainer CE
docker volume create portainer_data
docker run -d -p 8000:8000 -p 9443:9443 --name portainer \
  --restart=always \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v portainer_data:/data \
  portainer/portainer-ce:latest
```
Buka Portainer di browser: `https://192.168.100.100:9443` dan buat akun admin Portainer.

### Langkah 3: Clone Project & Siapkan Folder Data
```bash
sudo mkdir -p /opt/centralized-access-door/data
sudo chown -R 1000:1000 /opt/centralized-access-door
git clone <URL_REPO_GITHUB_KAMU> /opt/centralized-access-door
```

### Langkah 4: Deploy Stack di Portainer (Tanpa NFS)
Di Portainer: **Stacks -> Add Stack -> Web editor**, beri nama `access-door`, lalu tempel YAML ini:
```yaml
version: "3.8"

services:
  access-door-web:
    image: node:20-alpine
    working_dir: /app
    command: sh -c "npm install --production --no-audit --no-fund && node server.js"
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
      - ADMIN_PASSWORD=ganti-password-kuat
      - DEVICE_API_KEY=rahasia-esp32-key-2026
      - DATA_DIR=/app/data
      - TZ=Asia/Jakarta
    volumes:
      - /opt/centralized-access-door:/app
      - /opt/centralized-access-door/data:/app/data
    restart: unless-stopped
```
Klik **Deploy the stack**. Dashboard langsung aktif di `http://192.168.100.100:3000`.

---

## 4. Skenario 2: 1 Baremetal Proxmox — Portainer + NFS di Mesin yang Sama

### Opsi 2A: Gabung di 1 VM yang Sama (Docker + Portainer + NFS Server)

**Bisa dilakukan langsung di 1 VM Ubuntu (`192.168.100.100`)!**

#### 1. Install NFS Server & Client di VM yang sama
```bash
sudo apt update
sudo apt install -y nfs-kernel-server nfs-common

# Buat folder share NFS untuk data Access Door
sudo mkdir -p /srv/nfs/access-door/data
sudo chown -R 1000:1000 /srv/nfs/access-door
sudo chmod -R 775 /srv/nfs/access-door
```

#### 2. Konfigurasi `/etc/exports`
Edit `/etc/exports`:
```bash
sudo nano /etc/exports
```
Tambahkan baris berikut (sesuaikan subnet LAN kamu, misal `192.168.100.0/24`):
```text
/srv/nfs/access-door/data 127.0.0.1(rw,sync,no_subtree_check,no_root_squash) 192.168.100.0/24(rw,sync,no_subtree_check,no_root_squash)
```
Aktifkan export:
```bash
sudo exportfs -ra
sudo systemctl enable --now nfs-kernel-server
showmount -e 192.168.100.100
```

#### 3. Deploy di Portainer Menggunakan Volume NFS Lokal
Di Portainer (**Stacks -> Add Stack**), gunakan YAML berikut:
```yaml
version: "3.8"

services:
  access-door-web:
    image: node:20-alpine
    working_dir: /app
    command: sh -c "npm install --production --no-audit --no-fund && node server.js"
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
      - ADMIN_PASSWORD=ganti-password-kuat
      - DEVICE_API_KEY=rahasia-esp32-key-2026
      - DATA_DIR=/app/data
      - TZ=Asia/Jakarta
    volumes:
      - /opt/centralized-access-door:/app
      - access_door_nfs:/app/data
    restart: unless-stopped

volumes:
  access_door_nfs:
    driver: local
    driver_opts:
      type: nfs
      o: "addr=192.168.100.100,rw,nolock,soft,nfsvers=4"
      device: ":/srv/nfs/access-door/data"
```

---

### Opsi 2B: Pisah LXC/VM NFS + VM Docker di 1 PC Proxmox (Direkomendasikan)

Jika kamu punya 1 PC Proxmox dan ingin **arsitektur rapi + data aman terpisah**, cukup buat:
- **Container LXC 101 (`nfs-server`):** IP `192.168.100.50` — 1 Core, 512 MB RAM, 20 GB Disk (Debian 12 / Ubuntu 24.04, **Unprivileged = NO / Privileged** atau aktifkan fitur `NFS` di Options -> Features Proxmox agar bisa menjalankan `nfs-kernel-server`).
- **VM 102 (`docker-portainer`):** IP `192.168.100.100` — 2 Core, 4 GB RAM, 32 GB Disk (Ubuntu 24.04).

**Keunggulan Opsi 2B:**
- Hemat RAM (LXC NFS hanya makan ~80 MB RAM).
- VM Docker bisa di-snapshot, di-reset, atau ditambah menjadi 2–3 VM Swarm kapan saja tanpa menyentuh data NFS.
- Cara konfigurasinya identik dengan **Skenario 3** di bawah ini (cukup gunakan IP LXC `192.168.100.50` sebagai alamat NFS Server).

---

## 5. Skenario 3: NFS Server Terpisah (Dedicated NAS / VM) + Portainer & Docker Swarm

Cocok untuk cluster **Docker Swarm** (2+ node, misal `ubuntu-swarm1` di `192.168.100.100` dan `ubuntu-swarm2` di `192.168.100.101`) dengan **NFS Server Terpisah** (misal `192.168.100.50` — bisa berupa VM Ubuntu, TrueNAS, Synology, atau OpenMediaVault).

### Langkah 1: Konfigurasi di NFS Server (`192.168.100.50`)
```bash
sudo apt update && sudo apt install -y nfs-kernel-server

# Buat direktori aplikasi & data
sudo mkdir -p /srv/nfs/access-door/app
sudo mkdir -p /srv/nfs/access-door/data
sudo chown -R 1000:1000 /srv/nfs/access-door
sudo chmod -R 775 /srv/nfs/access-door
```

Edit `/etc/exports`:
```bash
sudo nano /etc/exports
```
Isi dengan IP subnet Docker Swarm:
```text
/srv/nfs/access-door/app  192.168.100.0/24(rw,sync,no_subtree_check,no_root_squash)
/srv/nfs/access-door/data 192.168.100.0/24(rw,sync,no_subtree_check,no_root_squash)
```
Terapkan & buka firewall (jika UFW aktif):
```bash
sudo exportfs -ra
sudo systemctl enable --now nfs-kernel-server
sudo ufw allow from 192.168.100.0/24 to any port nfs
```
*(Salin seluruh source code `centralized-access-door` ke `/srv/nfs/access-door/app` di NFS Server).*

### Langkah 2: Install NFS Client di SEMUA Node Docker Swarm
Jalankan di **semua node** (`ubuntu-swarm1`, `ubuntu-swarm2`, dst.):
```bash
sudo apt update && sudo apt install -y nfs-common

# Verifikasi bahwa node bisa melihat share NFS Server
showmount -e 192.168.100.50
```
Pastikan output menampilkan `/srv/nfs/access-door/app` dan `/srv/nfs/access-door/data`.

### Langkah 3: Inisialisasi Docker Swarm & Portainer (Jika Belum)
Di Manager (`ubuntu-swarm1`):
```bash
docker swarm init --advertise-addr 192.168.100.100
```
Jalankan perintah `docker swarm join ...` yang muncul di node Worker (`ubuntu-swarm2`).

Deploy Portainer Agent + Portainer CE untuk Swarm:
```bash
curl -L https://downloads.portainer.io/ce2-21/portainer-agent-stack.yml -o portainer-agent-stack.yml
docker stack deploy -c portainer-agent-stack.yml portainer
```

### Langkah 4: Deploy Stack di Portainer (Swarm + NFS Terpisah)
Buka Portainer (`https://192.168.100.100:9443`) -> **Stacks -> Add Stack -> Web editor**, nama stack `access-door`:

```yaml
version: "3.8"

services:
  access-door-web:
    image: node:20-alpine
    working_dir: /app
    command: sh -c "npm install --production --no-audit --no-fund && node server.js"
    ports:
      - target: 3000
        published: 3000
        protocol: tcp
        mode: ingress
    environment:
      - PORT=3000
      - ADMIN_PASSWORD=ganti-password-kuat
      - DEVICE_API_KEY=rahasia-esp32-key-2026
      - DATA_DIR=/app/data
      - TZ=Asia/Jakarta
    volumes:
      - access_door_app:/app
      - access_door_data:/app/data
    deploy:
      mode: replicated
      replicas: 1
      restart_policy:
        condition: on-failure
        delay: 5s

volumes:
  access_door_app:
    driver: local
    driver_opts:
      type: nfs
      o: "addr=192.168.100.50,rw,nolock,soft,nfsvers=4"
      device: ":/srv/nfs/access-door/app"
  access_door_data:
    driver: local
    driver_opts:
      type: nfs
      o: "addr=192.168.100.50,rw,nolock,soft,nfsvers=4"
      device: ":/srv/nfs/access-door/data"
```

> **Alternatif Lewat Menu Volumes Portainer:**
> Kamu juga bisa membuat volume NFS secara visual di Portainer via **Volumes -> Add Volume -> Aktifkan "Use NFS Volume"**, isi:
> - **Address:** `192.168.100.50`
> - **NFS Version:** `NFS4`
> - **Mount point:** `:/srv/nfs/access-door/data`
> - **Options:** `rw,nolock,soft`
>
> Lalu di Stack YAML cukup referensi `external: true`.

---

## 6. Setup HTTPS (Wajib untuk Kamera Face Unlock)

Browser modern (Chrome/Safari) mewajibkan **HTTPS** agar fitur **Kamera Face Unlock** bisa membuka webcam/kamera HP.
- **Opsi 1 (Termudah — Cloudflare Tunnel / `cloudflared`):** Arahkan domain (misal `https://acd.domainkamu.my.id`) langsung ke `http://192.168.100.100:3000` tanpa perlu buka port router!
- **Opsi 2 (Lokal — Nginx Proxy Manager):** Deploy Nginx Proxy Manager di Portainer, buat Proxy Host ke `192.168.100.100:3000` dengan SSL Let's Encrypt.

---

## 7. Konfigurasi Hardware & Firmware ESP32

1. Buka Web Dashboard -> login -> masuk ke tab **Kode ESP32**.
2. Pilih **Tipe Hardware ESP32**:
   - **ESP32 CP2102 (30/38-Pin + Shield DT-Y6593)** -> Pin default: `Relay=4, D0=18, D1=19, Beep=23, Exit=27, Sensor=33, Sound=32`.
   - **ESP32-S3 DevKitC-1 (44-Pin USB-C)** -> Pin default: `Relay=4, D0=5, D1=6, Beep=7, Exit=15, Sensor=17, Sound=18`.
3. Buka **Skematik 1:1 Fisik** (`/schematic-fisik.html`) untuk melihat diagram kabel 1:1 lengkap:
   - Pilih board (`ESP32 CP2102`, `ESP32-S3`, atau `PSU Control 12V 3A No Controller`).
   - Pilih tipe kunci (`EM Lock 2 Kabel`, `EM Lock 5 Kabel`, atau `Drop Bolt 5 Kabel`).
   - Pilih mode (`Pakai Reader RFID`, `Tanpa Reader (Web + Exit)`, dan opsional `+ Sensor Suara SEN-0014`).
4. Klik **Salin Kode** dan upload lewat Arduino IDE / PlatformIO.

---

## 8. Troubleshooting NFS & Portainer

| Gejala / Error | Penyebab | Solusi |
| :--- | :--- | :--- |
| `mount.nfs: Connection refused` / timeout | Service NFS belum jalan atau port `2049` diblokir firewall | Cek `sudo systemctl status nfs-kernel-server` dan buka port `2049` (TCP/UDP) di firewall NFS Server. |
| `mount.nfs: access denied by server` | IP node Docker tidak masuk di `/etc/exports` | Tambahkan subnet IP node ke `/etc/exports`, lalu jalankan `sudo exportfs -ra`. |
| `EACCES: permission denied` saat tulis `db.json` | Kepemilikan folder NFS bukan UID `1000` (`node`) | Jalankan `sudo chown -R 1000:1000 /srv/nfs/access-door/data` di NFS Server. |
| `Stale file handle` di container | NFS Server sempat restart / folder dihapus & dibuat ulang | Restart service di Portainer (**Update the service -> Force re-pull/restart**). |
| LXC Proxmox gagal start `nfs-kernel-server` | LXC dibuat Unprivileged tanpa fitur NFS | Di Proxmox GUI, buat LXC sebagai **Privileged** (hapus centang *Unprivileged container*) atau gunakan VM kecil untuk NFS. |
| `error: bad option` saat mount NFS di Docker | Paket `nfs-common` belum terinstall di node Docker | Install `sudo apt install -y nfs-common` di **setiap** node Docker. |
