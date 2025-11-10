// server.js
// File này chứa toàn bộ logic của server backend sử dụng Express và Google Gemini API
// Mục đích: Tạo câu hỏi phỏng vấn tự động dựa trên thông tin ứng viên

// Import thư viện express - framework web server cho Node.js
import express from "express";
// Import thư viện cors - cho phép frontend từ domain khác gọi API (Cross-Origin Resource Sharing)
import cors from "cors";
// Import thư viện dotenv - đọc biến môi trường từ file .env
import dotenv from "dotenv";
// Import thư viện path - xử lý đường dẫn file/thư mục
import path from "path";
// Import hàm fileURLToPath từ module url - chuyển đổi URL sang đường dẫn file
import { fileURLToPath } from "url";
// Import GoogleGenerativeAI từ thư viện @google/generative-ai - SDK để gọi Google Gemini API
import { GoogleGenerativeAI } from "@google/generative-ai";

// Đọc các biến môi trường từ file .env vào process.env
dotenv.config();

// ----- Paths (ESM) -----
// Trong ES Modules, không có __dirname và __filename sẵn như CommonJS
// Chuyển import.meta.url (URL của file hiện tại) sang đường dẫn file hệ thống
const __filename = fileURLToPath(import.meta.url);
// Lấy thư mục chứa file hiện tại (tương tự __dirname trong CommonJS)
const __dirname = path.dirname(__filename);

// ----- App & Middlewares -----
// Tạo ứng dụng Express mới
const app = express();
// Bật CORS - cho phép tất cả các domain gọi API này (có thể tùy chỉnh sau)
app.use(cors());
// Middleware parse JSON - tự động chuyển đổi body request từ JSON sang object JavaScript
app.use(express.json());
// Middleware parse URL-encoded - tự động parse dữ liệu form gửi lên dạng x-www-form-urlencoded
app.use(express.urlencoded({ extended: true }));

// ----- Gemini config -----
// Lấy API key từ biến môi trường GOOGLE_API_KEY trong file .env
const KEY = process.env.GOOGLE_API_KEY;
// Kiểm tra nếu không có API key thì báo lỗi và dừng chương trình
if (!KEY) {
  console.error("❌ Missing GOOGLE_API_KEY in .env");
  process.exit(1);
}
// Khởi tạo đối tượng GoogleGenerativeAI với API key vừa lấy được
const genAI = new GoogleGenerativeAI(KEY);

// Sử dụng model ổn định (tùy key của bạn). Có thể để 'gemini-1.5-pro' hoặc 'gemini-2.5-flash'
// Tên model Gemini sẽ sử dụng để generate nội dung
const MODEL_NAME = "gemini-2.5-flash";

// ----- Serve UI (public/index.html) -----
// Phục vụ các file tĩnh (HTML, CSS, JS, images) từ thư mục public
// Khi truy cập http://localhost:3000/style.css sẽ trả về file public/style.css
app.use(express.static(path.join(__dirname, "public")));

// Route GET "/" - trang chủ, trả về file index.html
app.get("/", (_req, res) => {
  // Gửi file index.html trong thư mục public
  // _req có dấu gạch dưới để báo hiệu tham số không được sử dụng
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ----- Health check -----
// Route GET "/health" - endpoint để kiểm tra server có hoạt động không
app.get("/health", (_req, res) => {
  // Trả về JSON với thông tin server đang chạy và model đang sử dụng
  res.json({ ok: true, service: "AI Recruitment Helper", model: MODEL_NAME });
});

// ----- Helpers -----
// Hàm buildPrompt: Tạo prompt (câu lệnh) để gửi cho Gemini API
// Nhận vào thông tin ứng viên: tên, vị trí, kinh nghiệm, kỹ năng
function buildPrompt({ name = "", position = "", experience = "", skills = "" }) {
  // Trả về chuỗi prompt với thông tin ứng viên được điền vào
  // ${name}, ${position}, ... là template string để chèn giá trị vào chuỗi
  return `
Bạn là một interviewer kỹ thuật. Hãy tạo danh sách 7–10 câu hỏi phỏng vấn cho ứng viên:

- Ứng viên: ${name}
- Vị trí: ${position}
- Kinh nghiệm: ${experience}
- Kỹ năng: ${skills}

YÊU CẦU:
1) Trộn Technical / Behavioral / Scenario.
2) Mỗi câu hỏi ngắn gọn, rõ ràng.
3) Trả về JSON đúng mẫu:

{
  "name": "${name}",
  "position": "${position}",
  "questions": [
    { "no": 1, "type": "Technical", "question": "..." }
  ]
}
`.trim(); // .trim() xóa khoảng trắng thừa ở đầu và cuối chuỗi
}

// Hàm safeParseJSON: Parse chuỗi JSON một cách an toàn, xử lý các trường hợp lỗi
// Nhận vào chuỗi s có thể chứa JSON
function safeParseJSON(s) {
  // Nếu chuỗi rỗng hoặc null/undefined thì trả về null
  if (!s) return null;
  // loại bỏ code fence ```json ... ```
  // Gemini thường trả về JSON kèm markdown code fence, cần loại bỏ
  const cleaned = s
    .replace(/^```json/i, "") // Xóa ```json ở đầu chuỗi (i = case insensitive)
    .replace(/^```/i, "") // Xóa ``` ở đầu chuỗi (phòng trường hợp không có chữ json)
    .replace(/```$/i, "") // Xóa ``` ở cuối chuỗi
    .trim(); // Xóa khoảng trắng thừa
  try {
    // Thử parse chuỗi thành object JavaScript
    return JSON.parse(cleaned);
  } catch {
    // Nếu parse lỗi (JSON không hợp lệ) thì trả về null
    return null;
  }
}

// ----- API: generate questions -----
// Route POST "/api/generate-questions" - API endpoint chính để tạo câu hỏi phỏng vấn
// async function vì cần đợi Gemini API trả về kết quả (bất đồng bộ)
app.post("/api/generate-questions", async (req, res) => {
  try {
    // Lấy dữ liệu từ body của request (JSON)
    // Sử dụng destructuring với giá trị mặc định rỗng nếu không có
    const { name = "", position = "", experience = "", skills = "" } = req.body || {};
    // Tạo prompt từ thông tin ứng viên
    const prompt = buildPrompt({ name, position, experience, skills });

    // Lấy model Gemini với tên đã cấu hình (MODEL_NAME)
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });

    // Gọi API Gemini để generate nội dung từ prompt
    // contents là mảng chứa cuộc hội thoại, role "user" là người dùng, parts chứa nội dung text
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    });

    // Lấy text từ response của Gemini
    // result?.response?.text?.() - optional chaining để tránh lỗi nếu không có response
    // ?? "" - nếu null/undefined thì dùng chuỗi rỗng
    const text = result?.response?.text?.() ?? "";

    // Parse text từ Gemini thành object JSON
    const payload = safeParseJSON(text);
    // Kiểm tra nếu parse không thành công hoặc không có mảng questions
    if (!payload || !Array.isArray(payload?.questions)) {
      // Trường hợp model trả về dạng văn bản, trả về raw để client hiển thị
      // Trả về status 200 (OK) với dữ liệu raw và ghi chú
      return res.status(200).json({
        name,
        position,
        raw: text, // Dữ liệu thô từ Gemini
        note: "Không parse được JSON chuẩn, trả về raw.",
      });
    }

    // Nếu parse thành công, trả về payload (object chứa name, position, questions)
    res.json(payload);
  } catch (err) {
    // Bắt lỗi nếu có vấn đề khi gọi Gemini API
    // In ra console để debug
    console.error("[Gemini ERROR]", err?.status, err?.statusText, err?.message || err);
    // Kiểm tra mã lỗi 404 - model không tồn tại
    if (err?.status === 404) {
      // Trả về lỗi 502 (Bad Gateway) với thông báo hướng dẫn
      return res.status(502).json({ error: "404: Model không hợp lệ cho API v1. Dùng 'gemini-1.5-pro' hoặc 'gemini-2.5-flash'." });
    }
    // Kiểm tra mã lỗi 401 - API key không hợp lệ hoặc không có quyền
    if (err?.status === 401) {
      // Trả về lỗi 401 (Unauthorized) với thông báo
      return res.status(401).json({ error: "401: API key không hợp lệ hoặc chưa được phép gọi." });
    }
    // Các lỗi khác - trả về lỗi 500 (Internal Server Error)
    res.status(500).json({ error: "Gemini service error" });
  }
});

// ----- Start server -----
// Lấy cổng từ biến môi trường PORT, nếu không có thì dùng 3000
const PORT = process.env.PORT || 3000;
// Khởi động server, lắng nghe trên cổng PORT
app.listen(PORT, () => {
  // In ra console thông báo server đã chạy và địa chỉ truy cập
  console.log(`🚀 AI Recruitment Helper running at http://localhost:${PORT}`);
});
