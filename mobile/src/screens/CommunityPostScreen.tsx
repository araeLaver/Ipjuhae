/**
 * Community Post Screen — 글 하나.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/AppNavigator';
import * as api from '../services/api';
import { ROLE_LABELS, authorDisplayName } from '../lib/community';
import {
  acceptCommunityEula,
  blockCommunityAuthor,
  checkObjectionableContent,
  commentAuthorBlockKey,
  COMMUNITY_EULA_SUMMARY,
  COMMUNITY_EULA_TITLE,
  CommunitySafetyState,
  DEFAULT_SAFETY_STATE,
  hideCommunityComment,
  hideCommunityPost,
  loadCommunitySafetyState,
  MODERATION_CONTACT_EMAIL,
  MODERATION_SLA_MESSAGE,
  MODERATION_TERMS_URL,
  postAuthorBlockKey,
  REPORT_REASONS,
} from '../lib/communitySafety';
import { colors } from '../theme';

const roleLabels = ROLE_LABELS as Record<string, string>;

/**
 * 역할 배지는 **운영자만** 세운다. 익명 게시판에서 일반 역할 라벨(임차인·임대인·중개사)은
 * 글쓴이의 신원 범위를 좁힌다. DOW-1176이 배지를 넣은 취지는 운영자 답을 눈에 걸리게
 * 하는 것 하나였다. (DOW-1236 UX 판정 — 웹 `AuthorRoleBadge`와 같은 규칙)
 */
const roleBadgeLabel = (role: string | null | undefined): string | null =>
  role === 'admin' ? (roleLabels[role] ?? null) : null;

interface Props {
  navigation: NativeStackNavigationProp<RootStackParamList, 'CommunityPost'>;
  route: RouteProp<RootStackParamList, 'CommunityPost'>;
}

const CommunityPostScreen: React.FC<Props> = ({ navigation, route }) => {
  const { postId } = route.params;
  const [post, setPost] = useState<api.CommunityPost | null>(null);
  const [comments, setComments] = useState<api.CommunityComment[]>([]);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [safety, setSafety] = useState<CommunitySafetyState>(DEFAULT_SAFETY_STATE);

  const visibleComments = useMemo(() => {
    const hiddenSet = new Set(safety.hiddenCommentIds);
    const blockedSet = new Set(safety.blockedAuthorKeys);
    return comments.filter(
      (c) => !hiddenSet.has(c.id) && !blockedSet.has(commentAuthorBlockKey(c.id))
    );
  }, [comments, safety.hiddenCommentIds, safety.blockedAuthorKeys]);

  const loadComments = useCallback(async (cursor?: string) => {
    if (cursor) setMoreLoading(true);
    else setCommentsLoading(true);
    setMoreError(false);
    setCommentsError(null);
    try {
      const page = await api.fetchCommunityCommentsPage(postId, cursor);
      setComments(previous => cursor
        ? [...previous, ...page.comments.filter(c => !previous.some(p => p.id === c.id))]
        : page.comments);
      setCommentsTotal(page.total ?? page.comments.length);
      setNextCursor(page.nextCursor ?? null);
    } catch (e) {
      if (cursor) setMoreError(true);
      else { setComments([]); setCommentsError('댓글을 불러오지 못했어요'); }
    } finally {
      setCommentsLoading(false);
      setMoreLoading(false);
    }
  }, [postId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPost(await api.fetchCommunityPost(postId));
    } catch (e) {
      setPost(null);
      setError('글을 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    void loadCommunitySafetyState().then(setSafety);
    load();
    loadComments();
  }, [load, loadComments]);

  const leaveToFeed = () => {
    if (navigation && typeof navigation.canGoBack === 'function' && navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  async function handleAcceptEula() {
    await acceptCommunityEula();
    setSafety((prev) => ({ ...prev, eulaAccepted: true }));
  }

  /**
   * 댓글을 남긴다. 로그인하지 않아도 된다 — 서버가 익명 댓글을 허용한다.
   *
   * 올린 뒤 목록을 다시 불러온다. 낙관적으로 화면에만 끼워 넣으면, 서버가
   * 거른 글(도배 한도·정화)이 내 화면에만 남아 있는 상태가 된다.
   */
  async function submitComment() {
    const body = draft.trim();
    if (!body || posting) return;
    if (!safety.eulaAccepted) {
      Alert.alert(
        COMMUNITY_EULA_TITLE,
        '댓글을 남기려면 커뮤니티 이용약관(EULA) 및 유해 콘텐츠 무관용 정책에 동의해 주세요.'
      );
      return;
    }
    const filterResult = checkObjectionableContent(body);
    if (!filterResult.ok) {
      Alert.alert('유해 콘텐츠 필터 안내', filterResult.reason);
      return;
    }
    setPosting(true);
    try {
      await api.createCommunityComment(postId, body);
      setDraft('');
      await loadComments();
    } catch (e) {
      Alert.alert(
        '남기지 못했어요',
        e instanceof Error && e.message ? e.message : '잠시 후 다시 시도해주세요.'
      );
    } finally {
      setPosting(false);
    }
  }

  function report() {
    Alert.alert('이 글을 신고할까요?', '사유를 선택하면 피드에서 즉시 숨겨집니다.', [
      { text: '취소', style: 'cancel' },
      ...REPORT_REASONS.map((reason) => ({
        text: reason,
        onPress: async () => {
          const next = await hideCommunityPost(safety, postId);
          setSafety(next);
          try {
            await api.reportCommunityPost(postId, reason);
          } catch {
            // 서버 응답이 지연돼도 피드에서는 즉시 제거한다.
          }
          Alert.alert('신고 접수 완료', MODERATION_SLA_MESSAGE, [
            { text: '확인', onPress: leaveToFeed },
          ]);
        },
      })),
    ]);
  }

  async function hidePostImmediately() {
    const next = await hideCommunityPost(safety, postId);
    setSafety(next);
    Alert.alert('숨김 완료', '이 게시물이 피드에서 즉시 제거되었습니다.', [
      { text: '확인', onPress: leaveToFeed },
    ]);
  }

  function blockPostAuthor() {
    Alert.alert(
      '작성자를 차단할까요?',
      '차단하면 이 작성자의 게시물이 즉시 제거되며, 신고 내역이 관리팀에 전달되어 24시간 이내 검토·제재됩니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '차단하기',
          style: 'destructive',
          onPress: async () => {
            const next = await blockCommunityAuthor(safety, postAuthorBlockKey(postId), { postId });
            setSafety(next);
            api.reportCommunityPost(postId, '악성 사용자 차단 신고').catch(() => undefined);
            Alert.alert('차단 완료', '해당 작성자가 차단되었고 게시물이 피드에서 즉시 제거되었습니다.', [
              { text: '확인', onPress: leaveToFeed },
            ]);
          },
        },
      ]
    );
  }

  function reportComment(comment: api.CommunityComment) {
    Alert.alert('이 댓글을 신고할까요?', '신고하면 댓글이 즉시 숨겨지며 24시간 이내 검토·조치됩니다.', [
      { text: '취소', style: 'cancel' },
      ...REPORT_REASONS.map((reason) => ({
        text: reason,
        onPress: async () => {
          const next = await hideCommunityComment(safety, comment.id);
          setSafety(next);
          api.reportCommunityPost(postId, `[댓글:${comment.id}] ${reason}`).catch(() => undefined);
          Alert.alert('신고 접수 완료', MODERATION_SLA_MESSAGE);
        },
      })),
    ]);
  }

  function blockCommentAuthor(comment: api.CommunityComment) {
    Alert.alert(
      '댓글 작성자를 차단할까요?',
      '차단하면 이 작성자의 댓글이 즉시 숨겨지며 24시간 이내 검토·제재됩니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '차단하기',
          style: 'destructive',
          onPress: async () => {
            const next = await blockCommunityAuthor(safety, commentAuthorBlockKey(comment.id), {
              commentId: comment.id,
            });
            setSafety(next);
            api
              .reportCommunityPost(postId, `[댓글작성자차단:${comment.id}]`)
              .catch(() => undefined);
            Alert.alert('차단 완료', '해당 작성자의 댓글이 즉시 숨겨졌습니다.');
          },
        },
      ]
    );
  }

  if (loading) return <ActivityIndicator style={styles.loader} color={colors.primary} />;

  if (error || !post) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error ?? '글을 찾을 수 없어요'}</Text>
      </View>
    );
  }

  const created = new Date(post.createdAt);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.metaRow}>
        <Text style={styles.author}>{authorDisplayName(post.authorRole)}</Text>
        {roleBadgeLabel(post.authorRole) ? (
          <Text style={[styles.roleTag, styles.roleTagAdmin]}>{roleBadgeLabel(post.authorRole)}</Text>
        ) : null}
        <Text style={styles.time}>
          {created.getMonth() + 1}월 {created.getDate()}일
        </Text>
      </View>

      <Text style={styles.title}>{post.title}</Text>
      <Text style={styles.body}>{post.body}</Text>

      {/* 댓글 수는 아래 댓글 머리글에서 한 번만 말한다. 같은 숫자를 두 줄 걸러
          두 번 두면 어느 쪽이 진짜인지 읽는 사람이 판단해야 한다. */}
      <View style={styles.statRow}>
        <Text style={styles.stat}>조회 {post.viewCount}</Text>
        <View style={styles.postModActions}>
          <TouchableOpacity onPress={hidePostImmediately} style={styles.modBtn}>
            <Text style={styles.reportText}>숨기기</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={report} style={styles.modBtn}>
            <Text style={styles.reportText}>신고</Text>
          </TouchableOpacity>
          {post.authorRole !== 'admin' ? (
            <TouchableOpacity onPress={blockPostAuthor} style={styles.modBtn}>
              <Text style={styles.blockText}>작성자 차단</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.commentsSection}>
        <Text style={styles.commentsTitle}>{commentsError ? '댓글' : `댓글 ${commentsTotal}`}</Text>

        {/* 앱에는 입력창 자체가 없어서 읽기 전용이었다. 커뮤니티가 성립하려면
            물어본 곳에서 답이 와야 한다. 가입 없이 바로 쓴다. */}
        <View style={styles.composer}>
          {!safety.eulaAccepted ? (
            <View style={styles.eulaInline}>
              <Text style={styles.eulaInlineTitle}>{COMMUNITY_EULA_TITLE}</Text>
              <Text style={styles.eulaInlineDesc}>{COMMUNITY_EULA_SUMMARY}</Text>
              <View style={styles.eulaInlineActions}>
                <TouchableOpacity style={styles.eulaAgreeBtn} onPress={handleAcceptEula}>
                  <Text style={styles.eulaAgreeBtnText}>이용약관(EULA)·무관용 정책 동의</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(MODERATION_TERMS_URL)}>
                  <Text style={styles.eulaTermsLink}>약관 보기</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
          <TextInput
            style={styles.composerInput}
            placeholder="답을 남겨주세요. 주소와 건물명은 적지 말아주세요."
            placeholderTextColor={colors.faint}
            value={draft}
            onChangeText={setDraft}
            multiline
            textAlignVertical="top"
            maxLength={2000}
          />
          <View style={styles.composerFoot}>
            {/* 지킬 수 있는 만큼만 약속한다 — 이름은 표시되지 않지만 작성 계정은
                신고 처리를 위해 저장된다(DOW-1236). */}
            <Text style={styles.composerNote}>
              익명으로 올라갑니다. 신고 처리를 위해 작성 계정만 내부에 기록됩니다.
            </Text>
            <TouchableOpacity
              style={[styles.composerBtn, (posting || !draft.trim()) && styles.composerBtnOff]}
              onPress={submitComment}
              disabled={posting || !draft.trim()}
            >
              <Text style={styles.composerBtnText}>{posting ? '올리는 중' : '댓글 남기기'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {commentsLoading ? (
          <ActivityIndicator style={styles.commentsLoader} color={colors.primary} />
        ) : commentsError ? (
          <View style={styles.commentsState}>
            <Text style={styles.commentsStateText}>{commentsError}</Text>
            <TouchableOpacity onPress={() => loadComments()} style={styles.retryBtn}>
              <Text style={styles.retryText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        ) : visibleComments.length === 0 ? (
          <View style={styles.commentsState}>
            <Text style={styles.commentsStateText}>아직 댓글이 없어요</Text>
          </View>
        ) : (
          visibleComments.map((comment) => (
            <View
              key={comment.id}
              style={[styles.commentCard, comment.authorRole === 'admin' && styles.commentCardAdmin]}
            >
              <View style={styles.commentMetaRow}>
                <Text style={styles.commentAuthor}>{authorDisplayName(comment.authorRole)}</Text>
                {roleBadgeLabel(comment.authorRole) ? (
                  <Text style={[styles.roleTag, styles.roleTagAdmin]}>{roleBadgeLabel(comment.authorRole)}</Text>
                ) : null}
                {comment.authorRole !== 'admin' ? (
                  <View style={styles.commentModActions}>
                    <TouchableOpacity onPress={() => reportComment(comment)}>
                      <Text style={styles.commentModText}>신고</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => blockCommentAuthor(comment)}>
                      <Text style={styles.commentBlockText}>차단</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
              <Text style={styles.commentBody}>{comment.body}</Text>
            </View>
          ))
        )}
        {nextCursor && !commentsError && (
          <TouchableOpacity disabled={moreLoading} onPress={() => loadComments(nextCursor)} style={styles.retryBtn}>
            <Text style={styles.retryText}>{moreLoading ? '불러오는 중…' : moreError ? '댓글 더 보기 다시 시도' : '댓글 더 보기'}</Text>
          </TouchableOpacity>
        )}

        <View style={styles.moderationFoot}>
          <Text style={styles.moderationFootText}>
            유해 콘텐츠 신고 시 24시간 이내 삭제 및 작성자 제재가 진행됩니다.
          </Text>
          <TouchableOpacity
            onPress={() =>
              Linking.openURL(
                `mailto:${MODERATION_CONTACT_EMAIL}?subject=${encodeURIComponent('[입주해] 부적절한 게시물 신고')}`
              )
            }
          >
            <Text style={styles.moderationFootLink}>신고·문의: {MODERATION_CONTACT_EMAIL}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  loader: { marginTop: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  errorText: { fontSize: 15, color: colors.muted },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  author: { fontSize: 13, color: colors.muted },
  roleTag: {
    fontSize: 11,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  roleTagAdmin: { backgroundColor: colors.primary, color: colors.white, borderColor: 'transparent' },
  time: { fontSize: 12, color: colors.faint, marginLeft: 'auto' },
  title: { fontSize: 21, fontWeight: 'bold', color: colors.ink, lineHeight: 30 },
  body: { fontSize: 15, color: colors.ink, lineHeight: 25, marginTop: 16 },
  statRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 28,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  stat: { fontSize: 12, color: colors.faint },
  postModActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 'auto' },
  modBtn: { paddingVertical: 2 },
  reportText: { fontSize: 12, color: colors.muted, textDecorationLine: 'underline' },
  blockText: { fontSize: 12, color: '#C0392B', fontWeight: '600' },
  eulaInline: {
    marginBottom: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.line,
  },
  eulaInlineTitle: { fontSize: 12, fontWeight: '700', color: colors.ink },
  eulaInlineDesc: { fontSize: 11.5, color: colors.muted, lineHeight: 16, marginTop: 4 },
  eulaInlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  eulaAgreeBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
  },
  eulaAgreeBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.white },
  eulaTermsLink: { fontSize: 11.5, color: colors.primaryInk, textDecorationLine: 'underline' },
  commentModActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto' },
  commentModText: { fontSize: 11.5, color: colors.muted, textDecorationLine: 'underline' },
  commentBlockText: { fontSize: 11.5, color: '#C0392B', fontWeight: '600' },
  moderationFoot: {
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  moderationFootText: { fontSize: 11.5, color: colors.faint, lineHeight: 17 },
  moderationFootLink: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primaryInk,
    textDecorationLine: 'underline',
    marginTop: 4,
  },
  commentsSection: { marginTop: 28 },
  commentsTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, marginBottom: 12 },
  composer: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    backgroundColor: colors.surface,
  },
  composerInput: { minHeight: 72, fontSize: 14, color: colors.ink, lineHeight: 21, padding: 0 },
  composerFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  // 안내 문구가 한 줄보다 길다. flex 없이 두면 좁은 화면에서 '댓글 남기기' 버튼을 밀어낸다.
  composerNote: { flex: 1, marginRight: 10, fontSize: 12, color: colors.faint },
  composerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  composerBtnOff: { opacity: 0.4 },
  composerBtnText: { fontSize: 13, fontWeight: '800', color: colors.white },
  commentsLoader: { marginVertical: 20 },
  commentsState: {
    alignItems: 'center',
    padding: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  commentsStateText: { fontSize: 13, color: colors.muted },
  retryBtn: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.background,
  },
  retryText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  commentCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    marginBottom: 10,
  },
  commentCardAdmin: { borderColor: colors.primary, backgroundColor: colors.tint },
  commentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6, flexWrap: 'wrap' },
  commentAuthor: { fontSize: 12, color: colors.muted },
  commentBody: { fontSize: 14, color: colors.ink, lineHeight: 22 },
});

export default CommunityPostScreen;
