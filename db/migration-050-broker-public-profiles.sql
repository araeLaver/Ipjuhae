-- 중개사 공개 프로필
--
-- 중개사 본인이 켜야만 공개된다(기본 비공개). 공개 페이지(/brokers/[slug])는
-- 표시명·사무소명·가입 연월과, 3건 이상일 때만 확인된 거래 수·평가 요약을 보인다.
-- 점수·등급·순위는 만들지 않는다.
--
-- slug는 추측할 수 없는 무작위 값(12자 이상)이다. user_id나 이름에서 만들지 않는다 —
-- 순번·이름으로 다른 중개사 페이지를 훑어볼 수 없게 하기 위해서다.
-- 주소·전화·이메일은 이 표에 두지 않는다.
CREATE TABLE IF NOT EXISTS broker_public_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug VARCHAR(32) NOT NULL UNIQUE CHECK (char_length(slug) >= 12 AND slug ~ '^[a-z0-9]+$'),
  display_name VARCHAR(30) NOT NULL CHECK (char_length(btrim(display_name)) > 0),
  office_name VARCHAR(50),
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
