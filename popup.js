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

    // 2. Check if paper already saved in database
    showStatus("🔍 Kiểm tra database...", "loading");
    const existsResponse = await fetch(
      `http://localhost:8080/api/papers/exists?doi=${encodeURIComponent(doi)}`
    );
    const existsData = await existsResponse.json();

    // 3. Fetch from backend
    showStatus("📡 Đang tải dữ liệu từ server...", "loading");
    const paperData = await fetchFromBackend(doi);
    currentPaperData = paperData;

    // 4. Display results
    displayPaperInfo(paperData, doi);

    // 5. If already saved, load filtered info automatically
    if (existsData.exists) {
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
      showStatus("✅ Đã tải bài báo thành công!", "success");
      saveButton.style.display = "block";
      saveButton.disabled = false;
      saveButton.innerHTML = "<span>💾</span><span>Lưu và Lọc Metadata</span>";
      saveButton.style.background =
        "linear-gradient(135deg, #667eea 0%, #764ba2 100%)";
    }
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
 * Display filtered information with AI insights
 */
function displayFilteredInfo(responseData) {
  // Handle response wrapper {data, isNew, message}
  const filtered = responseData.data || responseData;

  let html = `
    <div class="metadata-section" style="border-left-color: #667eea; background: #f8f9fa;">
      <h3 style="color: #495057; font-size: 14px; margin-bottom: 5px;">Bài báo #${filtered.paperId}</h3>
      <p style="font-size: 11px; color: #6c757d; margin: 0;">Phân tích Metadata</p>
    </div>
  `;

  // === QUALITY SCORE (Keep AI scoring but simplified) ===
  if (filtered.qualityAssessment) {
    const qa = filtered.qualityAssessment;
    const scoreColor =
      qa.overallScore >= 65
        ? "#28a745"
        : qa.overallScore >= 45
        ? "#ffc107"
        : "#dc3545";

    html += `
      <div class="metadata-section" style="border-left-color: ${scoreColor};">
        <h3 style="font-size: 13px;">Đánh giá Chất lượng: ${qa.overallScore}/100</h3>
        <div style="background: #e9ecef; height: 6px; border-radius: 3px; margin-top: 8px; overflow: hidden;">
          <div style="background: ${scoreColor}; width: ${qa.overallScore}%; height: 100%;"></div>
        </div>
        <p style="font-size: 11px; color: #6c757d; margin-top: 5px;">${qa.scoreLabel}</p>
      </div>
    `;

    // Impact Metrics (Real data)
    if (qa.impactMetrics) {
      const im = qa.impactMetrics;
      html += `
        <div class="metadata-section">
          <h3 style="font-size: 13px;">Chỉ số Trích dẫn</h3>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px;">
            <div style="background: #f8f9fa; padding: 8px; border-radius: 4px;">
              <div style="font-size: 11px; color: #6c757d;">Tổng trích dẫn</div>
              <div style="font-size: 16px; font-weight: bold; color: #495057;">${
                im.citationCount
              }</div>
            </div>
            <div style="background: #f8f9fa; padding: 8px; border-radius: 4px;">
              <div style="font-size: 11px; color: #6c757d;">Trích dẫn/năm</div>
              <div style="font-size: 16px; font-weight: bold; color: #495057;">${
                im.citationsPerYear?.toFixed(1) || "0.0"
              }</div>
            </div>
          </div>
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

    // Journal Quality (Real venue data)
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

    // Recency (Real publication date)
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

  // === SUMMARY (Simplified, less "AI marketing") ===
  if (
    filtered.summary &&
    filtered.summary.keyHighlights &&
    filtered.summary.keyHighlights.length > 0
  ) {
    html += `
      <div class="metadata-section">
        <h3 style="font-size: 13px;">Điểm nổi bật</h3>
        <ul style="margin: 8px 0 0 0; padding-left: 20px; font-size: 12px; line-height: 1.7;">
          ${filtered.summary.keyHighlights
            .map((h) => `<li style="margin-bottom: 5px;">${h}</li>`)
            .join("")}
        </ul>
      </div>
    `;
  }

  // === RECOMMENDATIONS (Real logic-based) ===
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

  // === WARNINGS (Important notes) ===
  if (filtered.warnings && filtered.warnings.length > 0) {
    html += `
      <div class="metadata-section" style="border-left-color: #ffc107; background: #fff9e6;">
        <h3 style="font-size: 13px; color: #856404;">Lưu ý quan trọng</h3>
        <ul style="margin: 8px 0 0 0; padding-left: 20px; font-size: 12px; line-height: 1.7; color: #856404;">
          ${filtered.warnings
            .map((w) => `<li style="margin-bottom: 5px;">${w}</li>`)
            .join("")}
        </ul>
      </div>
    `;
  }

  // Core paper info at bottom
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
      if (match) {
        // Remove trailing punctuation (., !, ?, etc)
        return match[0].replace(/[.,;!?]+$/, "");
      }

      return null;
    },
  });

  async function handleScholarSearch() {
  const query = searchInput.value.trim();
  if (!query) return;

  showStatus("🔍 Đang tìm trên Google Scholar...", "loading");
  
  try {
    // Gọi Backend của bạn
    const response = await fetch(
      `http://localhost:8080/api/search/scholar?query=${encodeURIComponent(query)}`
    );
    
    if (!response.ok) throw new Error("Lỗi server");
    
    const papers = await response.json();
    
    // Hiển thị kết quả
    let html = `<div class="search-results-header">Kết quả từ Google Scholar:</div>`;
    
    papers.forEach(p => {
      html += `
        <div class="search-result-card">
          <div class="result-title">
            <a href="${p.link}" target="_blank">${p.title}</a>
          </div>
          <div class="result-meta">
            ${p.publication_info || "N/A"}
            ${p.citation_count ? ` • 📊 ${p.citation_count} trích dẫn` : ""}
          </div>
          <div class="result-snippet">${p.snippet || ""}</div>
          
          <div class="result-actions">
            ${p.pdf_link ? 
              `<a href="${p.pdf_link}" class="btn-pdf" target="_blank">📄 Tải PDF</a>` : 
              `<span class="no-pdf">Không có PDF</span>`
            }
            <button onclick="analyzeThisUrl('${p.link}')" class="btn-analyze">🔍 Phân tích</button>
          </div>
        </div>
      `;
    });
    
    resultsEl.innerHTML = html;
    showStatus(`✅ Tìm thấy ${papers.length} bài báo`, "success");
    
  } catch (e) {
    showStatus("❌ Lỗi tìm kiếm: " + e.message, "error");
  }
}

  return results[0].result;
}
