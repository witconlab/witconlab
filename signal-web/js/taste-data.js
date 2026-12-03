// 부스 맛보기 내용. 공동체에서 자료가 오면 이 파일만 채우면 화면이 열린다.

// 3 꿈나무: 재난가방 싸기 (안전교육 4회기)
export const BAG = {
  limit: 8,
  items: [
    { id: 'water', icon: '💧', name: '물', need: true, why: '가장 먼저 챙겨요' },
    { id: 'food', icon: '🥫', name: '비상식량', need: true, why: '조리 없이 먹을 수 있는 것' },
    { id: 'light', icon: '🔦', name: '손전등·건전지', need: true, why: '정전에 대비해요' },
    { id: 'battery', icon: '🔋', name: '보조배터리', need: true, why: '연락이 끊기지 않게' },
    { id: 'med', icon: '💊', name: '상비약·밴드', need: true, why: '작은 상처부터 돌봐요' },
    { id: 'whistle', icon: '📣', name: '호루라기', need: true, why: '목소리 대신 구조 요청' },
    { id: 'mask', icon: '😷', name: '마스크', need: true, why: '연기·먼지를 막아요' },
    { id: 'blanket', icon: '🧣', name: '은박 담요', need: true, why: '가볍고 체온을 지켜요' },
    { id: 'contact', icon: '📇', name: '가족 연락처·사진', need: true, why: '휴대폰이 꺼져도 가족을 찾게' },
    { id: 'soap', icon: '🧼', name: '물티슈·휴대용 비누', need: true, why: '대피소에서 손 씻기' },
    { id: 'game', icon: '🎮', name: '게임기', need: false, why: '배터리는 연락용으로 아껴요' },
    { id: 'laptop', icon: '💻', name: '노트북', need: false, why: '무겁고 쓸 일이 적어요' },
    { id: 'pot', icon: '🍲', name: '큰 냄비', need: false, why: '무거워요. 대피소에서 나눠 써요' },
    { id: 'glass', icon: '🍾', name: '유리병 음료', need: false, why: '깨질 수 있어요. 물은 페트병으로' },
    { id: 'book', icon: '📚', name: '두꺼운 책', need: false, why: '가방은 가벼울수록 좋아요' },
    { id: 'dryer', icon: '💨', name: '헤어드라이어', need: false, why: '전기가 끊길 수 있어요' },
  ],
};

// 5 친절한 페미: 성평등 도서 100선 — 엑셀을 받으면 채운다
// { no: 1, title: '', author: '', shop: '책방 이름', line: '한 줄 (없으면 빈칸)' }
// 엑셀이 오면: 책 속 한 줄(쪽수)·표지 사진 칸도 받기로 함 → 그때 화면에 표지·인용 자리 추가
// BOOKS_SAMPLE: 목록을 받기 전 화면 시험용 예시 (책방 이름은 가짜, 화면에 '예시'로 보임)
export const BOOKS_SAMPLE = true;
export const BOOKS = [
  { no: 1, title: '선량한 차별주의자', author: '김지혜', shop: '예시 책방 A', line: '나도 모르게 하는 차별을 알아차리게 해요.' },
  { no: 2, title: '페미니즘의 도전', author: '정희진', shop: '예시 책방 B', line: '' },
  { no: 3, title: '82년생 김지영', author: '조남주', shop: '예시 책방 C', line: '평범한 하루에 숨은 이야기.' },
  { no: 4, title: '우리는 모두 페미니스트가 되어야 합니다', author: '치마만다 응고지 아디치에', shop: '예시 책방 D', line: '짧고 다정한 첫 책으로 좋아요.' },
  { no: 5, title: '나쁜 페미니스트', author: '록산 게이', shop: '예시 책방 E', line: '' },
];
// { name: '', where: '주소', hours: '', map: '지도 링크' }
export const SHOPS = []; // 예시에서는 비워 둠

// 6 남구미리네: 기사 속 표현 찾기 — {찾을 표현|바꿔 쓸 말 예시}
// sample: true 는 기사를 받기 전 시험용 예문 (화면에 '예문'이라고 보임)
export const ARTICLES = [
  { title: '예문 · 마을 돌봄방 이야기', sample: true,
    text: '{여의사|의사} 박○○ 씨는 퇴근 뒤 {집사람|배우자} 대신 아이를 데리러 마을 돌봄방에 들른다. 돌봄방 선생님은 "아이가 {여자답게|나답게} 얌전하다"고 웃었다. 이 돌봄방에는 {미혼모|비혼모} 가정도 함께한다.' },
];

// 4 어룡동: 생태 퍼즐 — 이미지를 받으면 채운다 { name: '생물 이름', img: 'img/puzzle-1.jpg', about: '한 줄' }
export const PUZZLES = [];

// 4 어룡동: 투어길 같이 걸어 보기 — 사진은 어룡동 생태 퍼즐(행사 부스 사진에서 잘라 냄)
// sample: true 동안은 지점 이름·이야기가 예시. 어룡동에서 코스 자료를 받으면 바꾼다
export const WALK = {
  sample: true,
  name: '장록숨결 생태 길',
  map: 'img/walk/wetland.jpg',
  // at: 지도 그림 위 자리 (가로·세로 0~1), 3D 걷기에서 씀
  stops: [
    { place: '황룡강교 둑길', meet: '박주가리', img: 'img/walk/milkweed.jpg', at: [0.15, 0.17], say: '가을이면 꼬투리가 터져 솜털 달린 씨앗이 바람을 타고 날아가요.' },
    { place: '황룡강 친수공원', meet: '찔레꽃', img: 'img/walk/rose.jpg', at: [0.6, 0.31], say: '5월이면 하얗고 수수한 꽃이 피어 길이 향기로워져요.' },
    { place: '강 건너는 길목', meet: '왜가리', img: 'img/walk/heron.jpg', at: [0.68, 0.49], say: '"나는 황룡강변의 멋쟁이 왜가리!" 물가에 가만히 서서 물고기를 기다려요.' },
    { place: '장록교 물가', meet: '수달', img: 'img/walk/otter.jpg', at: [0.8, 0.83], say: '바위 사이로 수달이 고개를 내밀어요. 맑은 물과 숨을 곳이 있어야 살 수 있어요.' },
  ],
  // 지점 사이 길 (둑길 점선을 따라)
  path: [[0.15, 0.17], [0.27, 0.19], [0.4, 0.24], [0.6, 0.31], [0.65, 0.4], [0.68, 0.49], [0.73, 0.6], [0.79, 0.7], [0.8, 0.83]],
  together: '탐조 해설사와 함께 어룡동 길을 실제로 걸어요. 신청은 어룡동 부스에서.',
};

// 1 신안동: 우리 집 수해 대비 점검 — kit는 안전키트에서 먼저 볼 것 (키트 목록을 받으면 맞춘다)
export const FLOOD = {
  sample: true,
  items: [
    { q: '우리 집에서 가장 가까운 대피소를 알아요', kit: '대피소 위치를 휴대폰 지도에 저장해 두세요' },
    { q: '장마 전에 집 앞 배수구를 치웠어요', kit: '집 앞 빗물받이의 낙엽·쓰레기를 치워요' },
    { q: '현관·창문으로 물이 들 때 막을 것이 있어요', kit: '안전키트의 물막이(모래주머니·흡수포)를 확인해요' },
    { q: '정전에 쓸 손전등이 바로 찾을 수 있는 곳에 있어요', kit: '안전키트의 손전등·건전지를 현관에 두세요' },
    { q: '가족과 만날 곳과 연락 방법을 정했어요', kit: '가족 연락처 카드를 키트에 넣어 두세요' },
  ],
};

// 2 새나가온: 모두의 시그널 — 카드 5종 (리뉴얼 설명서를 받으면 맞춘다)
export const SIGNAL_CARDS = [
  { id: 'yes', name: '동의', color: '#2f6fd6', say: '좋아, 함께할게' },
  { id: 'no', name: '거절', color: '#d64545', say: '싫어도 괜찮아' },
  { id: 'line', name: '경계', color: '#e0a400', say: '여기까지는 안 돼' },
  { id: 'body', name: '소중한 몸', color: '#3f9b4f', say: '내 몸은 내가 정해' },
  { id: 'birth', name: '탄생', color: '#d65ca0', say: '모든 생명은 소중해' },
];

// 부스별 맛보기 (ready가 false면 '준비 중'으로 보임)
export const TASTES = {
  b1: { kind: 'flood', title: '우리 집 수해 대비 점검', intro: '다섯 가지에 "예/아니오"로 답하면 안전키트에서 먼저 챙길 것을 알려 줘요.' },
  b2: { kind: 'pyramid', title: '모두의 시그널 마음쌓기', intro: '카드를 골라 빈칸에 올려요. 바로 아래 두 카드 중 하나와 같은 종류만 올릴 수 있어요.' },
  b3: { kind: 'bag', title: '재난가방 싸기', intro: `꼭 필요한 것을 ${BAG.limit}개만 골라 가방에 담아요.` },
  b4: { kind: 'walk', title: '투어길 같이 걸어 보기', intro: '어룡동 생태 길을 한 지점씩 걸으며 동네 생물을 만나요.' },
  b5: { kind: 'book', title: '오늘의 성평등 책 뽑기', intro: '책방 5곳이 고른 100권 중 한 권을 뽑아요.', wait: '100권 목록을 받으면 열려요.' },
  b6: { kind: 'article', title: '기사 다시 읽기', intro: '성차별적인 표현을 찾아 눌러 보세요. 찾은 말은 내 말로 바꿔 써요.' },
};
export const ready = (t) => t && (t.kind === 'bag' || t.kind === 'flood' || t.kind === 'pyramid' || (t.kind === 'book' && BOOKS.length > 0)
  || (t.kind === 'puzzle' && PUZZLES.length > 0) || (t.kind === 'walk' && WALK.stops.length > 0) || (t.kind === 'article' && ARTICLES.length > 0));
