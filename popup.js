/**
 * ============================================
 * Paper Analysis Extension - Main Popup Script
 * ============================================
 * Tìm DOI từ trang web, lấy dữ liệu paper từ backend,
 * hiển thị kết quả phân tích, và lưu paper vào database
 */

// ============================================
// 1. DOM ELEMENTS & STATE VARIABLES
// ============================================

const analyzeButton = document.getElementById("analyzeButton");
const saveButton = document.getElementById("saveButton");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");

const searchButton = document.getElementById("searchButton");
const searchInput = document.getElementById("searchInput");
const searchResultsEl = document.getElementById("searchResults");

// Lưu trữ dữ liệu của paper hiện tại
let currentDoi = null;
let currentPaperData = null;

// ============================================
// 2. INITIALIZATION
// ============================================

/**
 * Khởi tạo khi popup load
 * Gắn event listeners cho các button
 */
document.addEventListener("DOMContentLoaded", () => {
  if (analyzeButton) analyzeButton.addEventListener("click", handleAnalyzeClick);
  if (saveButton) saveButton.addEventListener("click", handleSaveClick);

  if (searchButton) {
    searchButton.addEventListener("click", handleScholarSearch);
  }

  // Thêm chức năng ấn Enter để tìm
  if (searchInput) {
    searchInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") handleScholarSearch();
    });
  }
});

// ============================================
// 3. MAIN HANDLERS
// ============================================

/**
 * Xử lý nút "Phân tích bài báo"
 * Flow: Tìm DOI → Kiểm tra database → Fetch dữ liệu từ backend → Hiển thị kết quả
 */
async function handleAnalyzeClick() {
  analyzeButton.disabled = true;
  analyzeButton.innerHTML = "<span>⏳</span><span>Đang phân tích...</span>";

  showStatus("Đang quét DOI trên trang này...", "loading");
  resultsEl.innerHTML = "";
  saveButton.style.display = "none";

  try {
    // Bước 1: Tìm DOI từ trang web hiện tại
    const doi = await findDoiOnPageAdvanced();
    if (!doi) {
      showStatus("❌ Không tìm thấy DOI trên trang này", "error");
      return;
    }

    currentDoi = doi;
    showStatus(`✅ Đã tìm thấy DOI: ${doi}`, "success");

    // Bước 2: Kiểm tra xem paper có trong database chưa
    showStatus("🔍 Kiểm tra database...", "loading");
    const existsResponse = await fetch(
      `http://localhost:8080/api/papers/exists?doi=${encodeURIComponent(doi)}`
    );
    const existsData = await existsResponse.json();

    // Bước 3: Lấy dữ liệu từ backend (OpenAlex)
    showStatus("📡 Đang tải dữ liệu từ server...", "loading");
    const paperData = await fetchFromBackend(doi);
    currentPaperData = paperData;

    // Bước 4: Hiển thị thông tin paper
    displayPaperInfo(paperData, doi);

    // Bước 5: Xử lý logic sau khi có dữ liệu
    if (existsData.exists) {
      // Paper đã có trong database - tải filtered info
      showStatus("📊 Đang tải thông tin đã lọc...", "loading");
      const filteredResponse = await fetch(
        `http://localhost:8080/api/papers/filtered?doi=${encodeURIComponent(
          doi
        )}`
      );
      if (filteredResponse.ok) {
        const filteredData = await filteredResponse.json();
        displayFilteredInfo(filteredData);
        showStatus("✅ Bài báo đã có trong database!", "success");
        saveButton.innerHTML = "<span>✅</span><span>Đã lưu trước đó</span>";
        saveButton.style.background =
          "linear-gradient(135deg, #6c757d 0%, #5a6268 100%)";
        saveButton.disabled = true;
      } else {
        showStatus("✅ Đã tải bài báo thành công!", "success");
        saveButton.style.display = "block";
      }
    } else {
      // Paper chưa có - hiển thị nút save
      showStatus("✅ Đã tải bài báo thành công! Nhấn nút 'Lưu' để lưu vào database", "success");
      saveButton.style.display = "block";
      saveButton.disabled = false;
      saveButton.innerHTML = "<span>💾</span><span>Lưu và Lọc Metadata</span>";
      saveButton.style.background =
        "linear-gradient(135deg, #667eea 0%, #764ba2 100%)";
    }
  } catch (error) {
    console.error("Error during analysis:", error);
    showStatus(`❌ Lỗi: ${error.message}`, "error");
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.innerHTML = "<span>🔍</span><span>Phân tích bài báo</span>";
  }
}

/**
 * Xử lý nút "Lưu và Lọc Metadata"
 * Flow: Gọi API save → Lưu vào database → Lọc metadata bằng AI → Hiển thị kết quả
 */
async function handleSaveClick() {
  if (!currentDoi) {
    showStatus("❌ Không có DOI", "error");
    return;
  }

  saveButton.disabled = true;
  saveButton.innerHTML = "<span>⏳</span><span>Đang xử lý...</span>";

  try {
    // Gọi API save - paper sẽ được lưu vào database
    const response = await fetch(
      `http://localhost:8080/api/papers/save?doi=${currentDoi}`,
      {
        method: "POST",
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    // Lấy dữ liệu đã lọc (có AI analysis)
    const filtered = await response.json();

    // Hiển thị thông tin đã lọc
    displayFilteredInfo(filtered);

    saveButton.innerHTML =
      "<span>✅</span><span>Đã lưu và lọc thành công!</span>";
    saveButton.style.background =
      "linear-gradient(135deg, #28a745 0%, #20c997 100%)";
    showStatus("✅ Đã lưu và lọc bài báo thành công!", "success");
  } catch (error) {
    console.error("Save error:", error);
    saveButton.innerHTML = "<span>❌</span><span>Lỗi - Thử lại</span>";
    saveButton.disabled = false;
    showStatus(`❌ Lỗi: ${error.message}`, "error");
  }
}

/**
 * Xử lý nút "Tìm kiếm bài báo" trên Google Scholar
 * Gọi API backend để search Google Scholar qua SerpAPI
 */
async function handleScholarSearch() {
  const query = searchInput.value.trim();
  
  if (!query) {
    showStatus("❌ Vui lòng nhập từ khóa tìm kiếm", "error");
    return;
  }

  searchButton.disabled = true;
  searchButton.innerHTML = "<span>⏳</span>";

  showStatus(`🔍 Đang tìm kiếm: "${query}"...`, "loading");
  searchResultsEl.innerHTML = "";

  try {
    // Gọi API search Google Scholar từ backend
    const response = await fetch(
      `http://localhost:8080/api/search/scholar?query=${encodeURIComponent(query)}&source=science_direct`
    );

    if (!response.ok) {
      throw new Error(`Lỗi tìm kiếm: ${response.status}`);
    }

    const papers = await response.json();

    // Kiểm tra xem có kết quả không
    if (!papers || papers.length === 0) {
      showStatus("❌ Không tìm thấy bài báo nào", "error");
      searchResultsEl.innerHTML = `
        <div class="metadata-section" style="text-align: center; color: #999;">
          <p style="margin: 20px 0;">Không có kết quả cho: "<strong>${query}</strong>"</p>
          <p style="font-size: 12px;">Thử tìm với từ khóa khác</p>
        </div>
      `;
      return;
    }

    // Hiển thị kết quả
    displayScholarResults(papers, query);
    showStatus(`✅ Tìm thấy ${papers.length} bài báo`, "success");

  } catch (error) {
    console.error("Search error:", error);
    showStatus(`❌ Lỗi tìm kiếm: ${error.message}`, "error");
  } finally {
    searchButton.disabled = false;
    searchButton.innerHTML = "<span>🔎</span>";
  }
}

// ============================================
// 4. DISPLAY FUNCTIONS
// ============================================

/**
 * Hiển thị kết quả tìm kiếm từ Google Scholar
 * @param {Array} papers - Danh sách bài báo từ Scholar
 * @param {string} query - Từ khóa tìm kiếm
 */
function displayScholarResults(papers, query) {
  let html = `
    <div class="metadata-section" style="background: #f8f9fa; border-left-color: #17a2b8;">
      <h3 style="color: #17a2b8;">🔍 Kết quả từ Google Scholar</h3>
      <p style="font-size: 12px; color: #666; margin-top: 5px;">
        Tìm thấy <strong>${papers.length}</strong> bài báo về "<strong>${query}</strong>"
      </p>
    </div>
  `;

  // Hiển thị từng paper
  papers.forEach((paper, index) => {
    html += `
      <div class="metadata-section" style="background: white; border-left-color: #17a2b8;">
        <h4 style="font-size: 13px; color: #333; margin-bottom: 8px; line-height: 1.4;">
          <strong>${index + 1}. ${paper.title || "Không có tiêu đề"}</strong>
        </h4>
        
        <div style="font-size: 12px; color: #666; line-height: 1.8;">
          ${paper.publication_info ? `<div>${paper.publication_info}</div>` : ""}
          ${paper.snippet ? `<div style="margin-top: 5px; font-style: italic;">${paper.snippet}</div>` : ""}
          ${paper.citation_count ? `<div style="margin-top: 5px;"><strong>Trích dẫn:</strong> ${paper.citation_count}</div>` : ""}
        </div>
        
        <div style="margin-top: 10px; display: flex; gap: 8px;">
          ${paper.link ? `<a href="${paper.link}" target="_blank" style="padding: 6px 12px; background: #17a2b8; color: white; text-decoration: none; border-radius: 4px; font-size: 11px;">🔗 Xem paper</a>` : ""}
          ${paper.pdf_link ? `<a href="${paper.pdf_link}" target="_blank" style="padding: 6px 12px; background: #28a745; color: white; text-decoration: none; border-radius: 4px; font-size: 11px;">📄 Tải PDF</a>` : ""}
        </div>
      </div>
    `;
  });

  searchResultsEl.innerHTML = html;
}

/**
 * Hiển thị thông tin cơ bản của paper (từ OpenAlex)
 * Bao gồm: Tiêu đề, tác giả, lĩnh vực, từ khóa, điểm nổi bật
 */
function displayPaperInfo(data, doi) {
  let html = `
    <!-- Card chứa thông tin cơ bản paper -->
    <div class="paper-card">
      <div class="paper-title">${data.title || "Không có tiêu đề"}</div>
      
      <!-- Các metadata cơ bản: năm, trích dẫn, DOI, PDF -->
      <div class="paper-meta">
        <div class="meta-item">
          <span class="meta-label">📅 Năm</span>
          <span class="meta-value">${data.publicationYear || "N/A"}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">📊 Trích dẫn</span>
          <span class="meta-value">${data.citationCount || 0}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">🔖 DOI</span>
          <span class="meta-value" style="font-size: 10px; word-break: break-all;">${doi}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">📄 PDF</span>
          <span class="meta-value">${
            data.pdfUrl ? "✅ Có sẵn" : "❌ N/A"
          }</span>
        </div>
      </div>
    </div>
  `;

  // Hiển thị danh sách tác giả
  if (data.authors && data.authors.length > 0) {
    const authorsText = data.authors
      .map((a) => `${a.firstName} ${a.lastName}`)
      .join(", ");
    html += `
      <div class="metadata-section">
        <h3>👥 Tác giả</h3>
        <p style="font-size: 13px; line-height: 1.6;">${authorsText}</p>
      </div>
    `;
  }

  // Hiển thị lĩnh vực nghiên cứu
  if (data.researchFields && data.researchFields.length > 0) {
    html += `
      <div class="metadata-section">
        <h3>🔬 Lĩnh vực nghiên cứu</h3>
        <div class="tags-container">
          ${data.researchFields
            .map((field) => `<span class="tag">${field.fieldName}</span>`)
            .join("")}
        </div>
      </div>
    `;
  }

  // Hiển thị từ khóa
  if (data.keywords && data.keywords.length > 0) {
    html += `
      <div class="metadata-section">
        <h3>🏷️ Từ khóa</h3>
        <div class="tags-container">
          ${data.keywords
            .map((keyword) => `<span class="tag">${keyword}</span>`)
            .join("")}
        </div>
      </div>
    `;
  }

  // Hiển thị điểm nổi bật của paper
  if (data.highlights && data.highlights.length > 0) {
    html += `
      <div class="metadata-section" style="border-left-color: #f5576c;">
        <h3>💡 Điểm nổi bật</h3>
        <ul class="section-list" style="margin-top: 10px;">
          ${data.highlights
            .map(
              (highlight) =>
                `<li style="background: #fff3cd; border-left: 3px solid #ffc107; padding: 12px;">${highlight}</li>`
            )
            .join("")}
        </ul>
      </div>
    `;
  }

  // Hiển thị tóm tắt nội dung
  if (data.contentPreview) {
    html += `
      <div class="metadata-section" style="border-left-color: #764ba2;">
        <h3>📄 Tóm tắt nội dung</h3>
        <p style="font-size: 12px; line-height: 1.6; color: #555; margin-top: 8px;">${data.contentPreview}</p>
      </div>
    `;
  }

  resultsEl.innerHTML = html;

  // Tải danh sách các paper trích dẫn nó (async, không chặn)
  loadCitations(doi);
}

/**
 * Hiển thị thông tin đã lọc bằng AI (sau khi save)
 * Bao gồm: Đánh giá chất lượng, chỉ số tác động, khuyến nghị, cảnh báo
 */
function displayFilteredInfo(responseData) {
  // Xử lý response có thể là wrapper {data, ...} hoặc direct data
  const filtered = responseData.data || responseData;

  let html = `
    <!-- Header: Thông tin paper ID -->
    <div class="metadata-section" style="border-left-color: #667eea; background: #f8f9fa;">
      <h3 style="color: #495057; font-size: 14px; margin-bottom: 5px;">Bài báo #${filtered.paperId}</h3>
      <p style="font-size: 11px; color: #6c757d; margin: 0;">Phân tích Metadata</p>
    </div>
  `;

  // ===== CHẤT LƯỢNG & ĐIỂM SỐ =====
  if (filtered.qualityAssessment) {
    const qa = filtered.qualityAssessment;
    // Xác định màu dựa trên điểm số
    const scoreColor =
      qa.overallScore >= 65
        ? "#28a745" // Xanh lá - Tốt
        : qa.overallScore >= 45
        ? "#ffc107" // Vàng - Bình thường
        : "#dc3545"; // Đỏ - Kém

    html += `
      <!-- Thanh điểm chất lượng -->
      <div class="metadata-section" style="border-left-color: ${scoreColor};">
        <h3 style="font-size: 13px;">Đánh giá Chất lượng: ${qa.overallScore}/100</h3>
        <div style="background: #e9ecef; height: 6px; border-radius: 3px; margin-top: 8px; overflow: hidden;">
          <div style="background: ${scoreColor}; width: ${qa.overallScore}%; height: 100%;"></div>
        </div>
        <p style="font-size: 11px; color: #6c757d; margin-top: 5px;">${qa.scoreLabel}</p>
      </div>
    `;

    // ===== CHỈ SỐ TRÍCH DẪN (dữ liệu thực từ OpenAlex) =====
    if (qa.impactMetrics) {
      const im = qa.impactMetrics;
      html += `
        <div class="metadata-section">
          <h3 style="font-size: 13px;">Chỉ số Trích dẫn</h3>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px;">
            <!-- Tổng số trích dẫn -->
            <div style="background: #f8f9fa; padding: 8px; border-radius: 4px;">
              <div style="font-size: 11px; color: #6c757d;">Tổng trích dẫn</div>
              <div style="font-size: 16px; font-weight: bold; color: #495057;">${
                im.citationCount
              }</div>
            </div>
            <!-- Trích dẫn trung bình mỗi năm -->
            <div style="background: #f8f9fa; padding: 8px; border-radius: 4px;">
              <div style="font-size: 11px; color: #6c757d;">Trích dẫn/năm</div>
              <div style="font-size: 16px; font-weight: bold; color: #495057;">${
                im.citationsPerYear?.toFixed(1) || "0.0"
              }</div>
            </div>
          </div>
          <!-- Xu hướng trích dẫn -->
          <p style="font-size: 12px; margin-top: 8px; color: #495057;">
            <strong>Xu hướng:</strong> ${im.citationTrend}
            ${
              im.isHighlyInfuential
                ? '<span style="color: #28a745; margin-left: 5px;">• Ảnh hưởng cao</span>'
                : ""
            }
          </p>
        </div>
      `;
    }

    // ===== NƠI XUẤT BẢN (dữ liệu thực từ OpenAlex) =====
    if (qa.journalQuality && qa.journalQuality.venueName) {
      const jq = qa.journalQuality;
      html += `
        <div class="metadata-section">
          <h3 style="font-size: 13px;">Nơi xuất bản</h3>
          <p style="font-size: 13px; margin-top: 5px; line-height: 1.6;">
            <strong>${jq.venueName}</strong><br>
            ${
              jq.impactFactor
                ? `Impact Factor: <strong>${jq.impactFactor}</strong><br>`
                : ""
            }
            ${
              jq.quartile && jq.quartile !== "Unknown"
                ? `Quartile: <span style="background: #17a2b8; color: white; padding: 2px 6px; border-radius: 3px; font-size: 10px;">${jq.quartile}</span>`
                : ""
            }
          </p>
        </div>
      `;
    }

    // ===== NĂM XUẤT BẢN (dữ liệu thực) =====
    if (qa.recencyScore) {
      const rs = qa.recencyScore;
      html += `
        <div class="metadata-section">
          <h3 style="font-size: 13px;">Năm xuất bản</h3>
          <p style="font-size: 13px; color: #495057;">
            <strong>${rs.yearsSincePublication}</strong> năm trước
            <span style="margin-left: 5px; color: #6c757d;">(${rs.freshnessLabel})</span>
          </p>
        </div>
      `;
    }
  }

  // ===== ĐIỂM NỔI BẬT CHÍNH (từ AI analysis) =====
  if (
    filtered.summary &&
    filtered.summary.keyHighlights &&
    filtered.summary.keyHighlights.length > 0
  ) {
    html += `
      <div class="metadata-section">
        <h3 style="font-size: 13px;">Điểm nổi bật chính</h3>
        <ul style="margin: 8px 0 0 0; padding-left: 20px; font-size: 12px; line-height: 1.7;">
          ${filtered.summary.keyHighlights
            .map((h) => `<li style="margin-bottom: 5px;">${h}</li>`)
            .join("")}
        </ul>
      </div>
    `;
  }

  // ===== GỢI Ý ĐỌC (logic-based recommendations) =====
  if (filtered.recommendations && filtered.recommendations.length > 0) {
    html += `
      <div class="metadata-section" style="border-left-color: #17a2b8;">
        <h3 style="font-size: 13px; color: #17a2b8;">Gợi ý đọc</h3>
        <ul style="margin: 8px 0 0 0; padding-left: 20px; font-size: 12px; line-height: 1.7; color: #495057;">
          ${filtered.recommendations
            .map((r) => `<li style="margin-bottom: 5px;">${r}</li>`)
            .join("")}
        </ul>
      </div>
    `;
  }

  // ===== CẢNH BÁO QUAN TRỌNG =====
  if (filtered.warnings && filtered.warnings.length > 0) {
    html += `
      <div class="metadata-section" style="border-left-color: #ffc107; background: #fff9e6;">
        <h3 style="font-size: 13px; color: #856404;">⚠️ Lưu ý quan trọng</h3>
        <ul style="margin: 8px 0 0 0; padding-left: 20px; font-size: 12px; line-height: 1.7; color: #856404;">
          ${filtered.warnings
            .map((w) => `<li style="margin-bottom: 5px;">${w}</li>`)
            .join("")}
        </ul>
      </div>
    `;
  }

  // ===== THÔNG TIN CHI TIẾT CUỐI CÙNG =====
  if (filtered.coreInfo) {
    const ci = filtered.coreInfo;
    html += `
      <div class="metadata-section" style="background: #f8f9fa;">
        <h3 style="font-size: 13px;">Thông tin chi tiết</h3>
        <div style="font-size: 12px; line-height: 1.8; color: #495057; margin-top: 8px;">
          ${
            ci.publicationDate
              ? `<div><strong>Ngày xuất bản:</strong> ${ci.publicationDate}</div>`
              : ""
          }
          ${
            ci.venue
              ? `<div><strong>Nơi xuất bản:</strong> ${ci.venue}</div>`
              : ""
          }
          ${
            ci.citationCount !== undefined
              ? `<div><strong>Trích dẫn:</strong> ${ci.citationCount}</div>`
              : ""
          }
          ${
            ci.authors && ci.authors.length > 0
              ? `<div><strong>Tác giả:</strong> ${ci.authors.join(", ")}</div>`
              : ""
          }
          ${
            ci.keywords && ci.keywords.length > 0
              ? `<div><strong>Từ khóa:</strong> ${ci.keywords.join(", ")}</div>`
              : ""
          }
          ${
            ci.pdfUrl
              ? `<div><strong>PDF:</strong> <a href="${ci.pdfUrl}" target="_blank" style="color: #17a2b8;">Có sẵn</a></div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  resultsEl.innerHTML = html;
}

/**
 * Tải danh sách các paper trích dẫn paper hiện tại
 * Giới hạn tối đa 10 trích dẫn để không quá cồng kềnh
 */
async function loadCitations(doi) {
  try {
    const response = await fetch(
      `http://localhost:8080/api/papers/citations?doi=${encodeURIComponent(
        doi
      )}`
    );
    if (!response.ok) return;

    const data = await response.json();

    // Nếu có dữ liệu trích dẫn, thêm vào kết quả hiển thị
    if (data.citations && data.citations.length > 0) {
      let html = `
        <div class="metadata-section">
          <h3>📚 Các bài trích dẫn (${data.citations.length})</h3>
          <ul class="section-list">
      `;

      // Duyệt qua từng trích dẫn (giới hạn 10 bài)
      data.citations.forEach((citation, index) => {
        if (citation.url && index < 10) {
          html += `
            <li>
              <a href="${citation.url}" target="_blank">
                ${citation.title || "Không có tiêu đề"} (${
            citation.year || "N/A"
          })
              </a>
            </li>
          `;
        }
      });

      html += `</ul></div>`;
      resultsEl.innerHTML += html;
    }
  } catch (error) {
    console.error("Failed to load citations:", error);
  }
}

// ============================================
// 5. API CALLS
// ============================================

/**
 * Lấy dữ liệu paper từ backend (OpenAlex API)
 * @param {string} doi - DOI của paper
 * @returns {Promise<Object>} - Dữ liệu paper từ OpenAlex
 */
async function fetchFromBackend(doi) {
  const url = `http://localhost:8080/api/papers?doi=${encodeURIComponent(doi)}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Lỗi backend: ${response.status}`);
  }

  return await response.json();
}

// ============================================
// 6. UTILITY FUNCTIONS
// ============================================

/**
 * Hiển thị thông báo trạng thái cho người dùng
 * @param {string} message - Nội dung tin nhắn
 * @param {string} type - Loại: 'loading', 'success', 'error'
 */
function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  statusEl.style.display = "block";
}

/**
 * Tìm DOI trên trang web hiện tại
 * Flow: Kiểm tra meta tags → Scan nội dung trang → Extract DOI bằng regex
 * @returns {Promise<string|null>} - DOI nếu tìm được, null nếu không
 */
async function findDoiOnPageAdvanced() {
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  let results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    function: () => {
      // Cách 1: Kiểm tra meta tag "citation_doi"
      const metaDoi = document.querySelector('meta[name="citation_doi"]');
      if (metaDoi) return metaDoi.content;

      // Cách 2: Kiểm tra meta tag "DC.Identifier"
      const metaDc = document.querySelector('meta[name="DC.Identifier"]');
      if (metaDc && metaDc.content.startsWith("10.")) return metaDc.content;

      // Cách 3: Scan toàn bộ nội dung trang tìm pattern DOI
      const doiRegex = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
      const bodyText = document.body.innerText;
      const match = bodyText.match(doiRegex);
      if (match) {
        return match[0].replace(/[.,;!?]+$/, "");
      }

      return null;
    },
  });

  return results[0] ? results[0].result : null;
}
