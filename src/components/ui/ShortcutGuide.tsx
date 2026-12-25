import { useEffect, useRef } from 'react';
import { Compass, Keyboard, MapPin, X } from 'lucide-react';
import { SHORTCUTS } from '../../config/shortcuts';

export function ShortcutGuide({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="shortcut-guide-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto w-[min(680px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-auto rounded-3xl border border-campfire/40 bg-[#1a242d] p-0 text-ivory shadow-hearth backdrop:bg-[#0d1017cc]">
      <header className="sticky top-0 flex items-center justify-between gap-3 border-b border-ivory/15 bg-[#20272d] px-5 py-4">
        <h2 id="shortcut-guide-title" className="flex items-center gap-2.5 font-display text-2xl font-semibold"><Compass size={23} className="text-campfire" aria-hidden="true" /> Hướng dẫn bình nguyên</h2>
        <button type="button" onClick={onClose} aria-label="Đóng hướng dẫn" className="hearth-pill grid size-10 shrink-0 place-items-center rounded-xl cursor-pointer"><X size={20} /></button>
      </header>
      <div className="grid gap-5 p-5">
        <section>
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Keyboard className="text-campfire" size={18} aria-hidden="true" /> Phím tắt</h3>
          <dl className="grid gap-1.5 sm:grid-cols-2">
            {SHORTCUTS.map(({ keys, label }) => (
              <div key={label} className="flex items-center justify-between gap-2 rounded-lg border border-ivory/10 bg-[#141d26] px-2.5 py-2">
                <dt className="text-xs leading-snug text-ivory/90">{label}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map((key) => <kbd key={key} className="rounded border border-campfire/30 bg-campfire/10 px-1.5 py-0.5 text-[10px] font-semibold text-campfire-glow">{key}</kbd>)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="space-y-2 rounded-xl border border-ivory/10 bg-[#1d2b34] p-3.5">
          <h3 className="flex items-center gap-2 font-semibold"><MapPin size={17} className="text-campfire" aria-hidden="true" /> Khám phá bản đồ</h3>
          <p className="text-sm text-ivory/85">Bấm M hoặc nút Bản đồ để xem vị trí của bạn và chọn địa điểm. Từ cổng, theo lối đất nện đến quảng trường. Đường nhựa từ sân trước cổng dẫn vào gara và nối đến Đèo Mây.</p>
          <p className="text-sm text-ivory/85">Bấm ghế có tên bạn để ngồi lại. Bảng tin nằm bên trái hiên nhà gỗ. Sân bắn súng nằm bên phải lối vào khi bạn nhìn về phía nhà.</p>
          <p className="text-sm text-ivory/85">Theo lối đá về phía trái đống lửa để đến cối xay gió. Quầy trà nằm ngay sau bãi xe đạp gần cổng. Cầu gỗ và chòi ngắm thác nằm bên hồ cá.</p>
          <p className="text-sm text-ivory/85">Bãi xe đạp ở ngay sau cổng. Gara Anh Em ở cuối đường nhựa về phía đông nam. Đến gần để mở cửa cuốn hoặc dùng nút Đưa xe về gara để xếp lại cả 7 ô tô. Dùng W/S để tiến hoặc lùi và A/D để rẽ. Khi ngồi trên xe hoặc xích đu, bấm V để đổi góc nhìn. Xích đu nằm trên lối đá phía trái đống lửa.</p>
          <p className="text-sm text-ivory/85">Theo lối đá phía trái đống lửa đến Anh Em Home, tòa nhà 11 tầng. Đến gần thang máy thì cửa tự mở. Bước vào hoặc bấm E, rồi click nút tầng trong cabin (hoặc bấm 1–9, 0 là tầng 10, phím trừ là sân thượng). Tầng 2 đến 10 có ban công: đi thẳng ra cửa kính giữa phòng. Tầng 9 là phòng gym: đến gần máy rồi bấm E để tập. Tầng 10 là phòng họp: đứng ở chỗ cạnh màn chiếu và bấm E để vẽ bảng chiến thuật cho cả phòng xem. Tầng 11 là sân thượng có ghế ngắm cảnh. Bấm Q để đứng dậy.</p>
          <p className="text-sm text-ivory/85">Rời gara rồi theo biển Đèo Rừng Mù Rally trên đường vòng phía bắc để đến cổng đua. Chế độ đua đôi bắt buộc 2 người/xe: Tài xế ngồi khóa cứng góc nhìn thứ nhất trong buồng lái, vượt đường đất rừng núi sương mù, dốc mù, bùn lầy (che tới 95% kính) và vực sâu không rào chắn. Tài xế giữ Space để drift, Shift để Nitro, F gạt bớt bùn (hồi 5,5s), R cứu hộ, M bật/tắt mic. Hoa tiêu xem radar hướng xe + cảnh báo dốc mù, bấm A/D/W/S/Q báo nhanh, E xịt rửa kính (hồi 10s).</p>
          <p className="text-sm text-ivory/75">Ở góc rộng, cuộn chuột để thu phóng và giữ chuột phải rồi kéo để dời góc máy. Trên điện thoại, chạm hai ngón để đổi góc, chụm hoặc mở để thu phóng và chạm đúp để nhảy.</p>
        </section>
      </div>
    </dialog>
  );
}
