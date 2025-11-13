# 📚 Trợ lý Nghiên cứu Chrome Extension

## Tính năng

✅ **Tự động phát hiện DOI** từ trang web đang đọc  
✅ **Hiển thị thông tin bài báo** (tiêu đề, tác giả, năm, số trích dẫn)  
✅ **References** - Danh sách các bài mà bài này trích dẫn  
✅ **Citations** - Danh sách các bài trích dẫn bài này  
✅ **Lưu vào Database** - Click nút "Lọc thông tin" để lưu vào Supabase  

---

## Cài đặt Extension

### 1. Mở Chrome Extensions
```
chrome://extensions/
```

### 2. Bật "Developer mode" (góc trên bên phải)

### 3. Click "Load unpacked" → Chọn thư mục `Extention AI`

### 4. Extension xuất hiện với icon 📚

---

## Sử dụng

### Bước 1: Mở một trang bài báo
Ví dụ:
- https://www.sciencedirect.com/science/article/pii/S2666603022000173
- https://arxiv.org/abs/2103.00020
- Bất kỳ trang nào có DOI

### Bước 2: Click vào Extension icon

### Bước 3: Click "Phân tích Bài báo"
- Extension sẽ tự động:
  - Tìm DOI trên trang
  - Gọi Semantic Scholar API
  - Hiển thị thông tin bài báo
  - Hiển thị References và Citations

### Bước 4 (Tùy chọn): Click "Lọc thông tin và Lưu vào Database"
- Gọi backend API (localhost:8080)
- Lưu vào Supabase PostgreSQL
- Bao gồm: paper, authors, affiliations, journal, volume, research fields

---

## Backend Setup

### 1. Chạy SQL Migration
Trước tiên, chạy script SQL này trong Supabase:

```sql
ALTER TABLE public.paper 
ADD COLUMN IF NOT EXISTS citation_count BIGINT,
ADD COLUMN IF NOT EXISTS pdf_url TEXT,
ADD COLUMN IF NOT EXISTS keywords TEXT;
```

### 2. Khởi động Backend
```powershell
cd C:\Users\PC\Downloads\backend-research
./mvnw spring-boot:run
```

Backend sẽ chạy tại: **http://localhost:8080**

### 3. API Endpoints

#### GET - Lấy thông tin paper
```
GET /api/papers?doi=10.1016/j.ijin.2022.08.005
```

#### POST - Lưu paper vào database
```
POST /api/papers/save?doi=10.1016/j.ijin.2022.08.005
```

---

## Cấu trúc Database

### Bảng chính: `paper`
```
paper_id, title, abstract, publication_date, doi, 
citation_count, pdf_url, keywords, conference_id, volume_id
```

### Bảng liên quan:
- `author` - Tác giả
- `affiliation` - Tổ chức/Đại học
- `journal` - Tạp chí
- `volume` - Tập/Số tạp chí
- `conference` - Hội nghị
- `publisher` - Nhà xuất bản
- `research_field` - Lĩnh vực nghiên cứu
- `paper_author` (N-N) - Liên kết paper-author
- `paper_field` (N-N) - Liên kết paper-field

---

## Troubleshooting

### Extension không tìm thấy DOI
- Kiểm tra trang web có DOI không (thường ở header hoặc citation info)
- Thử trang khác (ScienceDirect, IEEE, Springer, arXiv)

### Lỗi khi lưu vào database
- Kiểm tra backend đang chạy: `http://localhost:8080`
- Xem console log trong Extension (F12 → Console)
- Kiểm tra Supabase connection trong `application.properties`

### Paper đã tồn tại
- DOI là unique key, không thể lưu 2 lần
- Xóa paper cũ: `DELETE FROM paper WHERE doi = 'xxx';`

---

## Tech Stack

### Frontend (Extension)
- **Chrome Extension Manifest V3**
- **Semantic Scholar API** - Lấy metadata bài báo
- Vanilla JavaScript (không cần framework)

### Backend
- **Spring Boot 3.5.7**
- **Java 17**
- **PostgreSQL** (Supabase)
- **Hibernate/JPA**

---

## TODO / Tính năng tương lai

- [ ] Hiển thị PDF preview
- [ ] Lọc theo năm/tác giả
- [ ] Xuất citations ra BibTeX
- [ ] Lưu reading list
- [ ] Tìm kiếm semantic trong database
- [ ] Visualization graph citations

---

## License
MIT
