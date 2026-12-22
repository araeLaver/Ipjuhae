/** 운영 DB에 표를 만들고 메일 발송을 확인한 뒤에만 켠다. 꺼져 있으면 화면에도 보이지 않는다. */
export function checkRemindersEnabled(): boolean {
  return process.env.CHECK_REMINDERS_ENABLED === 'true'
}
