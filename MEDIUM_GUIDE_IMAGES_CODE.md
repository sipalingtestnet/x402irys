# Panduan Penempatan Gambar dan Code Snippets di Medium

## 📸 Penempatan Gambar di Medium

### 1. Diagram Arsitektur (Bagian Awal Artikel)

**Lokasi:** Setelah paragraf pendahuluan, sebelum bagian "Apa Itu X402 dan Irys?"

**Gambar yang Disarankan:**
- Diagram arsitektur lengkap sistem X402 + Irys
- Flow diagram top-up dan upload
- Komponen diagram (Client, Server, Irys, Blockchain)

**Format Medium:**
```markdown
![Arsitektur X402 + Irys](https://via.placeholder.com/800x400?text=X402+%2B+Irys+Architecture)
*Caption: Diagram arsitektur sistem X402 + Irys menunjukkan integrasi antara client, server, dan Irys storage*
```

**Link ke GitHub:**
```markdown
*Baca lebih lanjut di: [GitHub Repository](https://github.com/your-username/pay-per-reveal-x402-main)*
```

### 2. Sequence Diagram (Bagian Flow)

**Lokasi:** Di bagian "Bagaimana X402 dan Irys Bekerja Bersama?", setelah penjelasan flow

**Gambar yang Disarankan:**
- Sequence diagram untuk top-up flow
- Sequence diagram untuk upload flow
- Interaction diagram antara komponen

**Format:**
```markdown
![Top-Up Flow Sequence](https://via.placeholder.com/1000x600?text=Top-Up+Flow)
*Caption: Sequence diagram menunjukkan alur top-up menggunakan X402 payment*

**Code di GitHub:**
- `client/src/services/api.ts` (lines 82-103)
- `server/index.ts` (lines 688-768)
```

### 3. Screenshot Aplikasi (Bagian Demo)

**Lokasi:** Di bagian akhir artikel, sebelum kesimpulan

**Gambar yang Disarankan:**
- Screenshot halaman upload
- Screenshot halaman top-up
- Screenshot hasil upload dengan URL Irys

**Format:**
```markdown
![Aplikasi Upload File](https://via.placeholder.com/1200x700?text=Upload+File+Interface)
*Caption: Interface aplikasi untuk upload file ke Irys menggunakan balance*

**Lihat demo di:** [Live Demo](https://your-demo-url.com) | **Code:** [GitHub](https://github.com/your-username/pay-per-reveal-x402-main)
```

## 💻 Penempatan Code Snippets di Medium

### Strategi Penempatan Code

#### 1. **Kode Pendek (1-10 baris): Inline di Artikel**

**Lokasi:** Langsung di dalam paragraf atau setelah penjelasan konsep

**Contoh:**
```markdown
Server menggunakan `x402-hono` middleware untuk validasi pembayaran:

```typescript
app.use(paymentMiddleware(payTo, dynamicPaymentEndpoints, { url: facilitatorUrl }));
```

[Lihat implementasi lengkap](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts#L298-L309)
```

#### 2. **Kode Sedang (10-30 baris): Dalam Box Code**

**Lokasi:** Setelah penjelasan konsep, sebelum paragraf berikutnya

**Format:**
```markdown
**Implementation:**
```typescript
// server/index.ts
import { paymentMiddleware, Network } from "x402-hono";

const dynamicPaymentEndpoints = {
  "/api/pay/topup/starter": { price: "$0.10", network: "base-sepolia" },
  "/api/pay/topup/basic": { price: "$0.50", network: "base-sepolia" },
  // ... more endpoints
};

app.use(paymentMiddleware(payTo, dynamicPaymentEndpoints, { url: facilitatorUrl }));
```

**📍 File Location:** [`server/index.ts`](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts#L262-L309)
```

#### 3. **Kode Panjang (30+ baris): Referensi dengan Link**

**Lokasi:** Setelah penjelasan, dengan link ke GitHub

**Format:**
```markdown
Berikut adalah implementasi lengkap upload handler:

```typescript
async function handleUpload(c: any) {
  // ... (kode lengkap di GitHub)
}
```

**📁 Lihat implementasi lengkap:** 
- [`server/index.ts` - handleUpload function](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts#L853-L1171)
- [`client/src/services/api.ts` - uploadFile function](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/client/src/services/api.ts#L107-L158)
```

### Template Code Block dengan GitHub Link

```markdown
```typescript
// Kode snippet di sini
```

**Code di GitHub:**
```bash
# File: path/to/file.ts (lines X-Y)
# Link: https://github.com/your-username/pay-per-reveal-x402-main/blob/main/path/to/file.ts#LX-LY
```

**Penjelasan:**
- [ ] **Line numbers** membantu pembaca menemukan kode dengan cepat
- [ ] **File path** memberikan konteks lokasi
- [ ] **Direct link** memudahkan navigasi ke GitHub

## 📝 Template Section dengan Code dan Images

### Template 1: Concept Explanation

```markdown
## Judul Konsep

[Penjelasan konsep dalam 2-3 paragraf]

![Visual Diagram](image-url)
*Caption: Penjelasan visual diagram*

### Implementation

```typescript
// Code snippet (10-20 baris)
```

**📍 Code Location:**
- File: [`path/to/file.ts`](github-link) (lines X-Y)
- Related files: [`another-file.ts`](github-link)

### Key Points
- Point 1
- Point 2
- Point 3
```

### Template 2: Step-by-Step Tutorial

```markdown
## Step 1: Setup Environment

### 1.1 Install Dependencies

```bash
npm run install:all
```

**📁 File:** [`package.json`](github-link)

### 1.2 Configure Server

```bash
# .env file
FACILITATOR_URL=https://x402.org/facilitator
NETWORK=base-sepolia
ADDRESS=0x_YOUR_ADDRESS
PRIVATE_KEY=0x_YOUR_PRIVATE_KEY
```

**📍 Configuration:** [`server/.env.example`](github-link) atau [`README.md`](github-link#L46-L63)

![Configuration Screenshot](screenshot-url)
*Caption: Struktur file .env yang diperlukan*
```

## 🎨 Best Practices

### Untuk Gambar

1. **Ukuran Optimal:**
   - Width: 800-1200px untuk diagram
   - Width: 1200-1600px untuk screenshot
   - Format: PNG atau JPG (optimized)

2. **Caption yang Informatif:**
   - Jelaskan apa yang ditunjukkan gambar
   - Tambahkan link ke GitHub jika relevan
   - Sebutkan tools yang digunakan (misalnya: "Created with Excalidraw")

3. **Placement Strategy:**
   ```
   Paragraf penjelasan
   ↓
   [Gambar]
   ↓
   Caption dengan link GitHub
   ↓
   Paragraf lanjutan
   ```

### Untuk Code Snippets

1. **Length Guidelines:**
   - **Short (< 10 lines):** Inline atau box kecil
   - **Medium (10-30 lines):** Box code dengan link
   - **Long (> 30 lines):** Summary + link ke GitHub

2. **Syntax Highlighting:**
   - Selalu gunakan language identifier (typescript, bash, json, dll)
   - Medium otomatis highlight syntax

3. **File References:**
   - Selalu sertakan path file
   - Sertakan line numbers jika relevan
   - Link langsung ke GitHub dengan anchor `#LX-LY`

4. **Code Organization:**
   ```markdown
   **File Structure:**
   ```
   path/to/file.ts
   ├── Function 1 (lines 10-30)
   ├── Function 2 (lines 32-50)
   └── Exports (lines 52-55)
   ```
   
   [View full file](github-link)
   ```

## 📍 Rekomendasi Lokasi Spesifik untuk Artikel Ini

### Gambar yang Dibutuhkan

1. **Header Image** (1200x600px)
   - Lokasi: Top of article
   - Content: Title dengan logo X402 dan Irys

2. **Architecture Diagram** (1000x700px)
   - Lokasi: Setelah paragraf "Bagaimana X402 dan Irys Bekerja Bersama?"
   - Content: System architecture dengan arrows

3. **Flow Diagram** (1200x800px)
   - Lokasi: Di bagian "Flow Lengkap"
   - Content: Sequence diagram untuk top-up dan upload

4. **Code Structure Diagram** (800x600px)
   - Lokasi: Di bagian "Struktur Project"
   - Content: File tree dengan highlights

5. **Screenshots** (1200x700px)
   - Lokasi: Di bagian "Cara Menggunakan"
   - Content: Screenshot aplikasi yang running

### Code Snippets yang Perlu Ditampilkan

1. **Top-Up Flow** (client-side)
   - File: `client/src/services/api.ts`
   - Lines: 82-103
   - Format: Medium box dengan explanation

2. **Top-Up Handler** (server-side)
   - File: `server/index.ts`
   - Lines: 688-768
   - Format: Summary + link ke GitHub

3. **Irys Initialization**
   - File: `server/index.ts`
   - Lines: 54-100
   - Format: Code box dengan comments

4. **Upload Handler**
   - File: `server/index.ts`
   - Lines: 853-1171
   - Format: Summary dengan link ke GitHub (karena panjang)

5. **Payment Middleware Setup**
   - File: `server/index.ts`
   - Lines: 298-309
   - Format: Inline atau small box

6. **x402 Interceptor Setup**
   - File: `client/src/services/api.ts`
   - Lines: 1-33
   - Format: Code box dengan explanation

## 🔗 Template GitHub Links

### Direct File Link
```markdown
[`server/index.ts`](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts)
```

### Link dengan Line Numbers
```markdown
[`server/index.ts#L298-L309`](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts#L298-L309)
```

### Link ke Specific Function
```markdown
[`handleUpload function`](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts#L853-L1171)
```

### Link dengan Branch/Tag
```markdown
[`server/index.ts@main`](https://github.com/your-username/pay-per-reveal-x402-main/blob/main/server/index.ts)
```

## ✅ Checklist Sebelum Publish

- [ ] Semua gambar memiliki caption yang jelas
- [ ] Semua code snippets memiliki link ke GitHub
- [ ] Line numbers akurat dan dapat diakses
- [ ] Screenshots menunjukkan fitur yang dijelaskan
- [ ] Diagram jelas dan mudah dipahami
- [ ] Links GitHub semua working
- [ ] Code syntax highlighting benar
- [ ] File paths konsisten format

## 📌 Quick Reference

**Image Placement:**
- Top of article → Header image
- After concept → Architecture diagram
- After explanation → Flow diagram
- In tutorial → Screenshots
- End of article → Demo screenshots

**Code Placement:**
- Inline (< 10 lines) → Dalam paragraf
- Small box (10-30 lines) → Setelah penjelasan
- Long code (> 30 lines) → Summary + GitHub link
- Always include → File path + line numbers + GitHub link

