# Bình Nguyên Bán Muối — Our Little Campfire 🔥

> **Một nơi để trở về.**  
> *Dù ngoài kia có chuyện gì, ở đây vẫn có chỗ dành cho bạn.*

**Bình Nguyên Bán Muối** là một không gian tụ họp 3D thời gian thực ấm cúng, được thiết kế riêng cho một nhóm 7 người bạn thân. Thay vì giao diện mạng xã hội hay bảng điều khiển thông thường, website mang cảm giác như một tựa game indie nhỏ yên bình vào ban đêm — nơi bảy chiếc ghế gỗ cố định luôn xoay quanh đống lửa ấm trước hiên nhà gỗ, chờ mọi người trở về trò chuyện.

---

## 1. Công nghệ sử dụng

- **Frontend & 3D:** React 18, TypeScript (Strict), Vite 6, Three.js, React Three Fiber, `@react-three/drei`, `@react-three/postprocessing`
- **Chuyển động & Giao diện:** Tailwind CSS, GSAP (`gsap`), Motion (`motion/react`), Lucide React
- **Quản lý trạng thái:** Zustand
- **Âm thanh:** Bộ tổng hợp âm thanh thủ tục Web Audio API (tiếng lửa trại tí tách, gió đồng cỏ, tiếng dế đêm, mưa rả rích và nhạc nền acoustic không lời — tự tạo 100%, không phụ thuộc tệp âm thanh ngoài)
- **Backend & Thời gian thực:**
  - **Chế độ Production:** Vercel xác thực phiên đăng nhập. Supabase cung cấp PostgreSQL, Realtime và Edge Function `campfire-api`.
  - **Chế độ Demo Cục bộ (khi chưa cấu hình `.env` Supabase):** Máy chủ Node.js tích hợp trong Vite (`server/localDemoBackend.ts`) xử lý xác thực tên tiếng Việt phía server, quản lý phiên đăng nhập, lưu tin nhắn cục bộ và đồng bộ thời gian thực qua SSE giữa nhiều tab / nhiều trình duyệt trên cùng máy local (hiển thị nhãn rõ ràng **Chế độ Demo Cục bộ**).

---

## 2. Khởi chạy nhanh trên máy cục bộ

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển (http://localhost:5173)
npm run dev

# 3. Kiểm tra kiểu TypeScript và đóng gói bản Production
npm run build
```

---

## 3. Cấu trúc thư mục

```text
├── server/
│   └── localDemoBackend.ts         # Máy chủ xác thực & SSE thời gian thực cho Chế độ Demo Cục bộ
├── src/
│   ├── components/
│   │   ├── auth/                   # Màn hình đăng nhập điện ảnh (LoginOverlay)
│   │   ├── campfire/               # Đống lửa 3D sống động, tia lửa, than hồng & khói
│   │   ├── characters/             # 7 ghế gỗ cố định & 7 nhân vật chibi 3D (hạt muối 🧂, chớp mắt, vẫy tay...)
│   │   ├── chat/                   # Khung chat nhóm "Chuyện bên đống lửa" (Desktop & Mobile Bottom Sheet)
│   │   ├── environment/            # Nhà gỗ biển hiệu tiếng Việt, đồng cỏ, rừng thông, đom đóm, trăng sao
│   │   ├── three/                  # CameraRig (GSAP), PostProcessingEffects, WebGLFallback2D
│   │   └── ui/                     # TopBar, BottomControls, SettingsModal, WelcomeAndToast
│   ├── config/                     # Cấu hình góc máy, 4 mùa/thời tiết, biểu cảm, trạng thái & kho khóa AES-GCM
│   ├── hooks/                      # Hooks đồng bộ thời gian thực, âm thanh Web Audio & kiểm tra WebGL
│   ├── scenes/                     # CampfireScene (tổng hợp toàn bộ thế giới 3D)
│   ├── services/                   # Kết nối Supabase, Auth, Chat API, Realtime & Audio Engine
│   ├── stores/                     # Zustand stores (Auth, Campfire, Chat, UI)
│   ├── types/                      # Định nghĩa kiểu TypeScript nghiêm ngặt
│   └── utils/                      # Chuẩn hóa Unicode NFC, lọc XSS, giới hạn tốc độ (Rate Limit)
└── supabase/
    ├── functions/
    │   ├── campfire-auth/index.ts  # Chuyển tiếp endpoint cũ đến API xác thực Vercel
    │   └── campfire-api/index.ts   # Edge Function gửi/thu hồi tin nhắn, đổi trạng thái, lưu cài đặt
    └── migrations/
        └── 20261211000001_init_campfire_schema.sql # Schema PostgreSQL, Seed 7 ghế & RLS
```

---

## 4. Triển khai với Supabase (Đồng bộ đa thiết bị thực tế)

1. Tạo một dự án Supabase mới và chạy tệp migration:
   `supabase/migrations/20261211000001_init_campfire_schema.sql` trong SQL Editor hoặc qua `supabase db push`.
2. Triển khai Supabase Edge Function:
   ```bash
   supabase functions deploy campfire-api --no-verify-jwt
   ```
3. Sao chép `.env.example` thành `.env` và điền `VITE_SUPABASE_URL` cùng `VITE_SUPABASE_ANON_KEY` (tuyệt đối **không** đặt `SUPABASE_SERVICE_ROLE_KEY` ở phía frontend).
4. Đặt `CAMPFIRE_MEMBER_BIRTH_DATES` ở Vercel dưới dạng biến Sensitive, hoặc trong `.env.local` khi chạy bản demo. Giá trị là một đối tượng JSON theo mẫu trong `.env.example`. Dùng `null` cho thành viên được miễn ngày sinh.
5. Khi nâng cấp từ bộ cấp phiên cũ, chạy `node scripts/migrate-campfire.mjs login` sau migration `001_sessions_archery.sql`. Nếu còn ứng dụng gọi Edge Function `campfire-auth`, đặt secret Supabase `CAMPFIRE_AUTH_URL` trỏ đến API xác thực Vercel rồi triển khai bản chuyển tiếp.

> **Lưu ý trung thực về chế độ chạy:** Khi chưa cấu hình thông tin kết nối Supabase thực tế, ứng dụng chạy ở **Chế độ Demo Cục bộ** để kiểm thử giao diện 3D và nhiều cửa sổ trình duyệt trên cùng máy chủ dev. Đồng bộ nhiều thiết bị qua Internet chỉ hoạt động sau khi bạn kết nối dự án Supabase thật theo hướng dẫn trên.

### Phòng thoại

Sau khi đăng nhập, bấm **Thoại** để vào nghe. Bấm **Bật mic** và cấp quyền cho trình duyệt để nói. **Tắt mic** giúp bạn tiếp tục nghe với mic đã tắt. **Rời phòng** ngắt kết nối thoại. Mở trang qua HTTPS hoặc `localhost` để dùng mic. [Quyền truy cập mic trên trình duyệt](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Bản Vercel dùng phiên đăng nhập hiện có để cấp thông tin kết nối Supabase Realtime cho phòng thoại. Để hỗ trợ các mạng chặn kết nối trực tiếp, đặt `CAMPFIRE_TURN_URLS` và `CAMPFIRE_TURN_SECRET` trên Vercel với máy chủ TURN hỗ trợ thông tin đăng nhập tạm thời. [Cấu hình TURN với coturn](https://github.com/coturn/coturn/wiki/turnserver).

### Ai là gián điệp?

Bấm **Gián điệp** hoặc phím **I** sau khi đăng nhập. Bàn dành cho 3–7 người. Mỗi người xem từ khóa riêng và nhập một gợi ý ngắn ở mỗi vòng. Sau hai vòng, mỗi người chốt một phiếu. Cả bàn thấy tổng phiếu theo thời gian thực và biết danh tính gián điệp khi bỏ phiếu xong.

Với dự án Supabase mới, chạy `server/migrations/004_spy_room.sql` trong SQL Editor hoặc chạy `node scripts/migrate-campfire.mjs spy` với `POSTGRES_URL` trên máy chủ.

### Bản đồ Bình Nguyên

Bấm **M** hoặc **Bản đồ** để xem vị trí của bạn và chọn một địa điểm. Lối đất nện từ cổng dẫn tới quảng trường và lửa trại. Nhánh tây dẫn đến Anh Em Home, cối xay và bảng tin. Nhánh đông nối sân bắn, hồ cá và cầu gỗ. Đường nhựa nối sân trước cổng với gara và cổng đua Đèo Mây. Ba quỹ đất Bắc, Tây và Đông đã có lối tiếp cận cho công trình tương lai.

### Ô tô, xe đạp và xích đu

7 ô tô có chỗ đỗ trong Gara Anh Em ở phía đông nam. Đến gần để mở cửa cuốn hoặc bấm **Đưa xe về gara** để thu hồi cả 7 xe. Bãi xe đạp nằm gần cổng. Đến gần xe hoặc xích đu cạnh quầy trà, rồi bấm nút trên màn hình hoặc phím **E**. Dùng **WASD**, phím mũi tên hoặc nút điều hướng cảm ứng để lái. Xe giữ nguyên vị trí khi người lái xuống. Bấm **V** hoặc nút đổi góc nhìn để chuyển giữa góc thứ nhất, góc thứ ba và góc rộng. Khi ngồi xích đu, bấm **Đung đưa** để lấy đà.

Để dùng trên Vercel với Supabase mới, chạy lần lượt `005_ride_leases.sql`, `006_vehicle_parking.sql`, `007_car_fleet.sql` và `008_shared_world.sql` trong `server/migrations/`. Với `POSTGRES_URL`, các lệnh tương ứng là `node scripts/migrate-campfire.mjs rides`, `vehicles`, `fleet` và `world`.

### Đường đua Đèo Rừng Mù (Rally đôi 2 người/xe)

Rời gara và theo biển **Đèo Rừng Mù · Rally 2P** trên đường vòng phía bắc để đến cổng đua. Mỗi xe **bắt buộc 2 người** (tối đa 3 xe / 6 người): một người lái ô tô tới cổng bấm **Tạo xe (Tài xế)**, người còn lại đi tới cổng bấm **Lên ghế Hoa tiêu**. Đường đất rừng núi sương mù dày đặc với **dốc mù**, **11 vực sâu không rào chắn**, **18 vũng bùn lầy** và tốc độ cao (~200–280 km/h).

- **Tài xế:** khóa góc nhìn **thứ nhất bên trong buồng lái** (vô-lăng, taplo, đèn pha rọi xuyên sương, thấy Hoa tiêu ngồi cạnh cầm bản đồ), KHÔNG có minimap; giữ **Shift** dùng Nitro, giữ **Space** để drift cua tay áo, bấm **F** gạt bớt bùn kính lái (hồi 5,5s), bấm **R** cứu hộ, bấm **M** bật/tắt mic bộ đàm.
- **Hoa tiêu:** ngồi ghế phụ với radar hướng xe phóng to (hiện vực đỏ, bùn nâu, **dốc mù vàng**, đá, Nitro) và ghi chú cua WRC; bấm **A/D/W/S/Q** để bắn biển báo xuyên lớp bùn, bấm **E** để **Xịt rửa kính** hỗ trợ (hồi 10s), bấm **M** nói chuyện trực tiếp với tài xế.
- Phòng đua tự bật bộ đàm trực tiếp riêng từng xe (có nút chuyển sang **Cả đua**). Máy chủ lưu kỷ lục theo cặp đôi (Tài xế + Hoa tiêu).

Sau các migration xe và không gian chung, chạy `server/migrations/009_race.sql` hoặc `node scripts/migrate-campfire.mjs race` với `POSTGRES_URL` để mở phòng đua trên Vercel. Chạy tiếp `server/migrations/010_garage.sql` hoặc `node scripts/migrate-campfire.mjs garage` để đồng bộ cửa cuốn và thao tác đưa xe về gara.

---

## 5. Đăng nhập bằng họ tên và ngày sinh

- Máy chủ Vercel hoặc máy chủ demo Vite chuẩn hóa họ tên tiếng Việt và đối chiếu ngày sinh trước khi cấp phiên. Cấu hình ngày sinh nằm trong biến môi trường phía máy chủ.
- **Bảo vệ dữ liệu & chống giả mạo danh tính:** Mọi bảng dữ liệu đều bật Row Level Security (RLS), chặn hoàn toàn truy vấn đọc công khai khi chưa có phiên hợp lệ, và luôn suy xuất `member_id` từ phiên làm việc đã xác thực phía server.
- Họ tên chấp nhận chữ hoa, chữ thường và khoảng trắng thừa. Ngày sinh chấp nhận `dd/mm/yyyy`, `dd-mm-yyyy` và `yyyy-mm-dd`.

---

*“Bảy con người. Một đống lửa. Vô vàn câu chuyện.”*
