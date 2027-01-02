-- 계약 후 상호 평가 요청 메일
--
-- "확인된 거래"(lib/broker-profiles.ts CONFIRMED_TRANSACTION_WHERE)의 임대인·임차인에게
-- 거래 1건당 1인 1회만 평가 요청 메일을 보낸다. 행을 먼저 만들고 보낸 뒤 sent_at 을 채운다.
-- 실패하면 sent_at 이 비어 있으므로 다음 cron 실행에서 다시 보낸다.
--
-- token 은 평가 화면(/reviews/request/[token]) 링크용 무작위 값이다. 토큰만으로는 아무것도
-- 할 수 없고, 로그인한 사용자가 recipient_id 와 같아야 화면이 열린다.
-- 상대방 이름·주소·금액은 이 표에 두지 않는다.
CREATE TABLE IF NOT EXISTS review_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES trust_transaction_contexts(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(64) NOT NULL UNIQUE,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (transaction_id, recipient_id)
);

-- 아직 안 보낸 행만 훑는다.
CREATE INDEX IF NOT EXISTS idx_review_requests_unsent ON review_requests(id) WHERE sent_at IS NULL;
