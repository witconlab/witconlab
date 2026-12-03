// 부스 맛보기 내용. 공동체에서 자료가 오면 이 파일만 채우면 화면이 열린다.

// 3 꿈나무: 재난가방 싸기 (안전교육 4회기)
export const BAG = {
  limit: 8,
  items: [
    { id: 'water', name: '물', need: true, why: '가장 먼저 챙겨요' },
    { id: 'food', name: '비상식량', need: true, why: '조리 없이 먹을 수 있는 것' },
    { id: 'light', name: '손전등·건전지', need: true, why: '정전에 대비해요' },
    { id: 'battery', name: '보조배터리', need: true, why: '연락이 끊기지 않게' },
    { id: 'med', name: '상비약·밴드', need: true, why: '작은 상처부터 돌봐요' },
    { id: 'whistle', name: '호루라기', need: true, why: '목소리 대신 구조 요청' },
    { id: 'mask', name: '마스크', need: true, why: '연기·먼지를 막아요' },
    { id: 'blanket', name: '은박 담요', need: true, why: '가볍고 체온을 지켜요' },
    { id: 'contact', name: '가족 연락처·사진', need: true, why: '휴대폰이 꺼져도 가족을 찾게' },
    { id: 'soap', name: '물티슈·휴대용 비누', need: true, why: '대피소에서 손 씻기' },
    { id: 'game', name: '게임기', need: false, why: '배터리는 연락용으로 아껴요' },
    { id: 'laptop', name: '노트북', need: false, why: '무겁고 쓸 일이 적어요' },
    { id: 'pot', name: '큰 냄비', need: false, why: '무거워요. 대피소에서 나눠 써요' },
    { id: 'glass', name: '유리병 음료', need: false, why: '깨질 수 있어요. 물은 페트병으로' },
    { id: 'book', name: '두꺼운 책', need: false, why: '가방은 가벼울수록 좋아요' },
    { id: 'dryer', name: '헤어드라이어', need: false, why: '전기가 끊길 수 있어요' },
  ],
};

// 5 친절한 페미: 성평등 도서 100선 — 엑셀을 받으면 채운다
// { no: 1, title: '', author: '', shop: '책방 이름', line: '한 줄 (없으면 빈칸)' }
export const BOOKS = [];
// { name: '', where: '주소', hours: '', map: '지도 링크' }
export const SHOPS = [];

// 6 남구미리네: 기사 속 표현 찾기 — {찾을 표현|바꿔 쓸 말 예시}
// sample: true 는 기사를 받기 전 시험용 예문 (화면에 '예문'이라고 보임)
export const ARTICLES = [
  { title: '예문 · 마을 돌봄방 이야기', sample: true,
    text: '{여의사|의사} 박○○ 씨는 퇴근 뒤 {집사람|배우자} 대신 아이를 데리러 마을 돌봄방에 들른다. 돌봄방 선생님은 "아이가 {여자답게|나답게} 얌전하다"고 웃었다. 이 돌봄방에는 {미혼모|비혼모} 가정도 함께한다.' },
];

// 4 어룡동: 생태 퍼즐 — 이미지를 받으면 채운다 { name: '생물 이름', img: 'img/puzzle-1.jpg', about: '한 줄' }
export const PUZZLES = [];

// 부스별 맛보기 (ready가 false면 '준비 중'으로 보임)
export const TASTES = {
  b2: { kind: 'wait', title: '모두의 시그널 보드게임', wait: '보드게임 리뉴얼 설명서를 받으면 열려요.' },
  b3: { kind: 'bag', title: '재난가방 싸기', intro: `꼭 필요한 것을 ${BAG.limit}개만 골라 가방에 담아요.` },
  b4: { kind: 'puzzle', title: '마을 생태 퍼즐', intro: '두 조각을 차례로 누르면 자리가 바뀌어요.', wait: '퍼즐 그림을 받으면 열려요.' },
  b5: { kind: 'book', title: '오늘의 성평등 책 뽑기', intro: '책방 5곳이 고른 100권 중 한 권을 뽑아요.', wait: '100권 목록을 받으면 열려요.' },
  b6: { kind: 'article', title: '기사 다시 읽기', intro: '성차별적인 표현을 찾아 눌러 보세요. 찾은 말은 내 말로 바꿔 써요.' },
};
export const ready = (t) => t && (t.kind === 'bag' || (t.kind === 'book' && BOOKS.length > 0)
  || (t.kind === 'puzzle' && PUZZLES.length > 0) || (t.kind === 'article' && ARTICLES.length > 0));
