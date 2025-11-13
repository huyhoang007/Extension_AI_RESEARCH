// DOM Elements
const analyzeButton = document.getElementById("analyzeButton");
const saveButton = document.getElementById("saveButton");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");

let currentDoi = null;
let currentPaperData = null;

// Event Listeners
document.addEventListener("DOMContentLoaded", () => {
  analyzeButton.addEventListener("click", handleAnalyzeClick);
  saveButton.addEventListener("click", handleSaveClick);
});

/**
 * Main analysis handler
 */
async function handleAnalyzeClick() {
  analyzeButton.disabled = true;
  analyzeButton.innerHTML = "<span>⏳</span><span>Đang phân tích...</span>";

  showStatus("Đang quét DOI trên trang này...", "loading");
  resultsEl.innerHTML = "";
  saveButton.style.display = "none";

  try {
    // 1. Find DOI
    const doi = await findDoiOnPageAdvanced();
    if (!doi) {
      showStatus("❌ Không tìm thấy DOI trên trang này", "error");
      return;
    }

    currentDoi = doi;
    showStatus(`✅ Đã tìm thấy DOI: ${doi}`, "success");

    // 2. Fetch from backend
    showStatus("📡 Đang tải dữ liệu từ server...", "loading");
    const paperData = await fetchFromBackend(doi);
    currentPaperData = paperData;

    // 3. Display results
    displayPaperInfo(paperData, doi);
    showStatus("✅ Đã tải bài báo thành công!", "success");

    saveButton.style.display = "block";
  } catch (error) {
    console.error("Error:", error);
    showStatus(`❌ Lỗi: ${error.message}`, "error");
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.innerHTML = "<span>🔍</span><span>Phân tích bài báo</span>";
  }
}

/**
 * Save and filter handler
 */
async function handleSaveClick() {
  if (!currentDoi) {
    showStatus("❌ Không có DOI", "error");
    return;
  }

  saveButton.disabled = true;
  saveButton.innerHTML = "<span>⏳</span><span>Đang xử lý...</span>";

  try {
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

    const filtered = await response.json();

    // Display filtered information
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
 * Display paper information
 */
function displayPaperInfo(data, doi) {
  let html = `
    <div class="paper-card">
      <div class="paper-title">${data.title || "Không có tiêu đề"}</div>
      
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

  // Authors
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

  // Research Fields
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

  // Keywords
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

  // Highlights (NEW)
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

  // Content Preview (NEW)
  if (data.contentPreview) {
    html += `
      <div class="metadata-section" style="border-left-color: #764ba2;">
        <h3>📄 Tóm tắt nội dung</h3>
        <p style="font-size: 12px; line-height: 1.6; color: #555; margin-top: 8px;">${data.contentPreview}</p>
      </div>
    `;
  }

  resultsEl.innerHTML = html;

  // Load citations asynchronously
  loadCitations(doi);
}

/**
 * Display filtered information
 */
function displayFilteredInfo(filtered) {
  let html = `
    <div class="metadata-section" style="border-left-color: #28a745; background: #d4edda;">
      <h3 style="color: #28a745;">✅ Lọc Metadata</h3>
      <p style="font-size: 12px; color: #155724; margin-top: 8px;">
        <strong>Paper ID:</strong> ${filtered.paperId}<br>
        <strong>Mô tả:</strong> ${filtered.tableDescription || "N/A"}
      </p>
    </div>
  `;

  // Important fields from metadata
  if (filtered.importantFields && filtered.importantFields.length > 0) {
    html += `<div class="metadata-section">
      <h3>⭐ Các trường quan trọng (Đã lọc qua Metadata)</h3>`;

    filtered.importantFields.forEach((field) => {
      html += `
        <div class="important-field">
          <div class="field-name">${field.columnName}</div>
          <div class="field-value">${field.value || "N/A"}</div>
          <div class="field-description">${field.description}</div>
        </div>
      `;
    });

    html += `</div>`;
  }

  // Summary info
  html += `
    <div class="metadata-section">
      <h3>📋 Tóm tắt</h3>
      <div class="paper-meta">
        <div class="meta-item">
          <span class="meta-label">📅 Năm</span>
          <span class="meta-value">${
            filtered.publicationYear || filtered.publicationDate || "N/A"
          }</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">📊 Trích dẫn</span>
          <span class="meta-value">${filtered.citationCount || 0}</span>
        </div>
      </div>
  `;

  if (filtered.publicationVenue) {
    html += `<p style="margin-top: 10px; font-size: 12px;"><strong>📰 Xuất bản tại:</strong> ${filtered.publicationVenue}</p>`;
  }

  if (filtered.authors && filtered.authors.length > 0) {
    html += `<p style="margin-top: 8px; font-size: 12px;"><strong>👥 Tác giả:</strong> ${filtered.authors.join(
      ", "
    )}</p>`;
  }

  if (filtered.researchFields && filtered.researchFields.length > 0) {
    html += `
      <div style="margin-top: 10px;">
        <strong style="font-size: 12px;">🔬 Lĩnh vực:</strong>
        <div class="tags-container" style="margin-top: 6px;">
          ${filtered.researchFields
            .map((field) => `<span class="tag">${field}</span>`)
            .join("")}
        </div>
      </div>
    `;
  }

  if (filtered.keywords && filtered.keywords.length > 0) {
    html += `
      <div style="margin-top: 10px;">
        <strong style="font-size: 12px;">🏷️ Từ khóa:</strong>
        <div class="tags-container" style="margin-top: 6px;">
          ${filtered.keywords
            .map((keyword) => `<span class="tag">${keyword}</span>`)
            .join("")}
        </div>
      </div>
    `;
  }

  html += `</div>`;

  resultsEl.innerHTML = html + resultsEl.innerHTML;
}

/**
 * Load citations from backend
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

    if (data.citations && data.citations.length > 0) {
      let html = `
        <div class="metadata-section">
          <h3>📚 Các bài trích dẫn (${data.citations.length})</h3>
          <ul class="section-list">
      `;

      data.citations.forEach((citation, index) => {
        if (citation.url && index < 10) {
          // Limit to 10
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

/**
 * Fetch paper data from backend
 */
async function fetchFromBackend(doi) {
  const url = `http://localhost:8080/api/papers?doi=${encodeURIComponent(doi)}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Lỗi backend: ${response.status}`);
  }

  return await response.json();
}

/**
 * Show status message
 */
function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  statusEl.style.display = "block";
}

/**
 * Find DOI on page
 */
async function findDoiOnPageAdvanced() {
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  let results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    function: () => {
      // Check meta tags
      const metaDoi = document.querySelector('meta[name="citation_doi"]');
      if (metaDoi) return metaDoi.content;

      const metaDc = document.querySelector('meta[name="DC.Identifier"]');
      if (metaDc && metaDc.content.startsWith("10.")) return metaDc.content;

      // Scan page content
      const doiRegex = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
      const bodyText = document.body.innerText;
      const match = bodyText.match(doiRegex);
      if (match) return match[0];

      return null;
    },
  });

  return results[0].result;
}
