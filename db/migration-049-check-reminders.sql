-- 보증금 점검(/check) 뒤 "잔금일 전날 등기부 다시 확인" 알림.
-- 계정 없이 쓰는 기능이므로 이메일·날짜·해지 토큰만 둔다. 금액·주소는 저장하지 않는다.
-- 메일을 보내면 행을 지운다(보관하지 않음).
CREATE TABLE IF NOT EXISTS check_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  remind_on DATE NOT NULL,
  cancel_token VARCHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (email, remind_on)
);
CREATE INDEX IF NOT EXISTS idx_check_reminders_remind_on ON check_reminders(remind_on);
