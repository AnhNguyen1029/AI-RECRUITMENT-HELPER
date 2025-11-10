// test-gemini.mjs
// File này dùng để test thử Google Gemini API xem có hoạt động không
// Có thể chạy riêng file này để kiểm tra API key và kết nối với Gemini

// Import cấu hình dotenv - tự động load biến môi trường từ file .env
import 'dotenv/config';
// Import GoogleGenerativeAI từ thư viện @google/generative-ai để gọi Gemini API
import { GoogleGenerativeAI } from '@google/generative-ai';

// Tên model Gemini sẽ sử dụng để test
// Có thể thay đổi thành 'gemini-1.5-pro-latest' nếu muốn dùng model pro
const MODEL_NAME = 'gemini-1.5-flash-latest'; // hoặc 'gemini-1.5-pro-latest'

// Khởi tạo đối tượng GoogleGenerativeAI với API key từ biến môi trường GOOGLE_API_KEY
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

// Hàm main bất đồng bộ (async) để test gọi Gemini API
async function main() {
  try {
    // Lấy model Gemini với tên đã cấu hình
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });
    // Gọi API generateContent với prompt đơn giản
    // Prompt: Yêu cầu tạo 5 câu hỏi phỏng vấn cho Frontend Developer (React/JS)
    const result = await model.generateContent(
      'Hãy tạo 5 câu hỏi phỏng vấn cho Frontend Dev (React/JS).'
    );
    // In ra console kết quả text mà Gemini trả về
    console.log('REPLY:\n', result.response.text());
  } catch (err) {
    // Nếu có lỗi xảy ra, in ra mã lỗi (status code)
    console.error('STATUS:', err?.status);
    // In ra chi tiết lỗi từ response hoặc toàn bộ object err nếu không có response.error
    console.error('DETAIL:', err?.response?.error ?? err);
  }
}

// Gọi hàm main() để chạy test
main();
