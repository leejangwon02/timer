# 논술 타이머 (최종본)

기능
- 대학 버튼 클릭 → 즉시 시작
- 원형 진행률 표시
- 5분 전 알림(1회) + 종료 알림 (소리 + 진동)
- 설정 파일 불러오기 (CSV/JSON)
- 설정 내보내기 (CSV/JSON)
- 프리셋 초기화
- 같은 PC/브라우저에서는 자동 저장(localStorage)

## 실행
```bash
npm install
npm run dev
```

## 파일 형식

### CSV
`public/presets.sample.csv` 참고
- 1열: 학교
- 2열: 시간(분)
- 3열: 이모지(선택)

### JSON
`public/presets.sample.json` 참고
- `name` + `minutes` (또는 `seconds`)
- 한글 키도 지원: `학교`, `시간`

## 배포 (Vercel)
- GitHub에 push
- Vercel에서 Import
- Build: `npm run build`
- Output: `dist`
