import React, { useMemo, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GlassSurface, GlassFinish, raisedGlass } from '../components/GlassSurface';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurTargetView, BlurView } from 'expo-blur';
import * as DocumentPicker from 'expo-document-picker';
import { ArrowUp, BookOpen, Calculator, ChevronDown, ChevronRight, ChevronUp, CodeXml, Cpu, FileCheck, GraduationCap, Hash, Megaphone, MessageCircle, PanelLeftClose, PanelLeftOpen, Pencil, Plus, RefreshCw, Search, Send, SlidersHorizontal, Trash2, Users, X, Wrench, TrendingUp, MessagesSquare } from 'lucide-react-native';
import { C, attachmentIconFor } from '../constants';
import { styles, blue, ink, muted } from '../styles';
import type { Member, Message, MessageAttachment, Reaction, Role } from '../types';

type BlurTarget = React.RefObject<React.ElementRef<typeof View> | null>;

const channelIcons: Record<string, typeof Megaphone> = {
  announcements: Megaphone, DIT111: TrendingUp, DIT103: BookOpen, ICT: Cpu,
  PROGRAMMING: CodeXml, DIT107: Wrench, DIT101: Calculator,
  'general-chat': MessagesSquare, 'exam-prep': GraduationCap, assignments: FileCheck,
};
type HubMessageRowProps = { message: Message; parent: Message | null; attachments: MessageAttachment[]; reactions: Reaction[]; currentUserId: string; onReply: (message: Message) => void; onReact: (message: Message, emoji: string) => void; onOpenAttachment: (attachment: MessageAttachment) => void; onEdit: (message: Message) => void; onDelete: (message: Message) => void };

function HubMessageRow({ message, parent, attachments, reactions, currentUserId, onReply, onReact, onOpenAttachment, onEdit, onDelete }: HubMessageRowProps) {
  const isOwn = message.user_id === currentUserId;
  const sender = message.cohort_members;
  const translateX = useRef(new Animated.Value(0)).current;
  const [reactionMenuOpen, setReactionMenuOpen] = useState(false);
  const reactionTotals = Array.from(new Set(reactions.map(item => item.emoji))).map(emoji => ({ emoji, count: reactions.filter(item => item.emoji === emoji).length }));
  const panHandlers = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dx > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
    onPanResponderMove: (_event, gesture) => translateX.setValue(Math.min(78, Math.max(0, gesture.dx))),
    onPanResponderRelease: (_event, gesture) => {
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true, stiffness: 230, damping: 20, mass: 0.7 }).start();
      if (gesture.dx >= 62 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2) onReply(message);
    },
    onPanResponderTerminate: () => Animated.spring(translateX, { toValue: 0, useNativeDriver: true, stiffness: 230, damping: 20, mass: 0.7 }).start(),
    onPanResponderTerminationRequest: () => false,
  }).panHandlers, [message, onReply, translateX]);

  return <Animated.View {...panHandlers} style={[styles.hubMessageRow, isOwn && styles.hubMessageRowOwn, { transform: [{ translateX }] }]}>
    {!isOwn && <View style={styles.messageAvatar}><Text style={styles.messageAvatarText}>{(sender?.display_name || 'C').trim().slice(0, 1).toUpperCase()}</Text></View>}
    <View style={[styles.hubMessageColumn, isOwn && styles.hubMessageColumnOwn]}>
      {!isOwn && <View style={styles.hubMessageSenderLine}><Text numberOfLines={1} style={styles.messageSender}>{sender?.display_name || 'Classmate'}</Text>{sender && sender.role !== 'Student' && <Text style={styles.hubRoleTag}>{sender.role}</Text>}</View>}
      <Pressable accessibilityRole="button" accessibilityLabel={`Message from ${sender?.display_name || 'classmate'}. Hold to react, swipe right to reply`} delayLongPress={380} onLongPress={() => setReactionMenuOpen(true)} style={[styles.hubMessageBubble, isOwn && styles.hubMessageBubbleOwn]}>
        {parent && <View style={styles.replyQuote}><Text style={styles.replyQuoteTitle}>Replying to {parent.cohort_members?.display_name || 'Classmate'}</Text><Text numberOfLines={2} style={styles.replyQuoteText}>{parent.body}</Text></View>}
        <Text style={[styles.hubMessageBody, isOwn && styles.hubMessageBodyOwn]}>{message.body}</Text>
        {attachments.map(attachment => { const Icon = attachmentIconFor(attachment.mime_type); return <Pressable key={attachment.id} accessibilityRole="button" accessibilityLabel={'Open attachment ' + attachment.file_name} onPress={() => onOpenAttachment(attachment)} style={styles.attachmentTile}><View style={styles.attachmentIcon}><Icon size={20} color={blue} strokeWidth={2} /></View><View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.attachmentName}>{attachment.file_name}</Text><Text style={styles.attachmentMeta}>{Math.max(1, Math.round(attachment.file_size / 1024))} KB · Tap to open</Text></View></Pressable>; })}
      </Pressable>
      <View style={[styles.hubMessageFooter, isOwn && styles.hubMessageFooterOwn]}>{reactionTotals.length > 0 && <View style={styles.hubReactionTotals}>{reactionTotals.map(item => <Text key={item.emoji} style={styles.hubReactionTotal}>{item.emoji} {item.count}</Text>)}</View>}<Text style={styles.hubMessageTime}>{message.edited_at ? 'Edited · ' : ''}{new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View>
    </View>
    <Modal visible={reactionMenuOpen} transparent animationType="fade" onRequestClose={() => setReactionMenuOpen(false)}><View style={styles.reactionMenuShade}><Pressable accessibilityLabel="Close message actions" onPress={() => setReactionMenuOpen(false)} style={StyleSheet.absoluteFill} /><View style={styles.reactionMenu}><Text style={styles.reactionMenuTitle}>Message actions</Text><View style={styles.reactionMenuChoices}>{['👍', '❤️', '😂'].map(emoji => <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={'React with ' + emoji} onPress={() => { onReact(message, emoji); setReactionMenuOpen(false); }} style={styles.reactionMenuChoice}><Text style={styles.reactionMenuEmoji}>{emoji}</Text></Pressable>)}</View>
      {isOwn && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, alignSelf: 'stretch', borderTopWidth: 1, borderTopColor: '#dce5ee', marginTop: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit message" onPress={() => { setReactionMenuOpen(false); onEdit(message); }} style={{ width: 42, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e4edf6' }}><Pencil size={18} color="#31577d" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Delete message" onPress={() => { setReactionMenuOpen(false); onDelete(message); }} style={{ width: 42, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3e4e4' }}><Trash2 size={18} color="#a34848" /></Pressable>
      </View>}
    </View></View></Modal>
  </Animated.View>;
}

export type HubScreenProps = {
  channelRailWidth: Animated.Value;
  role: Role; members: Member[]; membersOpen: boolean; onToggleMembers: () => void; onChangeMemberRole: (member: Member) => void;
  channelsExpanded: boolean; onToggleChannels: () => void; channelSearchOpen: boolean; onToggleChannelSearch: () => void; channelQuery: string; onChangeChannelQuery: (value: string) => void;
  collapsedChannelGroups: string[]; onToggleChannelGroup: (name: string) => void; channel: string; onSelectChannel: (value: string) => void;
  messages: Message[]; messageAttachments: MessageAttachment[]; reactions: Reaction[]; currentUserId: string; chatBusy: boolean; hasOlderMessages: boolean; olderBusy: boolean;
  onRefreshMessages: () => void; onLoadOlderMessages: () => void; onReply: (message: Message) => void; onReact: (message: Message, emoji: string) => void; onOpenAttachment: (attachment: MessageAttachment) => void;
  onEditMessage: (message: Message) => void; onDeleteMessage: (message: Message) => void;
};
type HubComposerProps = { blurTargetRef: BlurTarget; keyboardVisible: boolean; replyTo: Message | null; onCancelReply: () => void; pendingAttachments: DocumentPicker.DocumentPickerAsset[]; onRemoveAttachment: (index: number) => void; chatBusy: boolean; channel: string; role: Role; onPickAttachments: () => void; draft: string; onChangeDraft: (value: string) => void; onSendMessage: () => void };

export function HubScreen(props: HubScreenProps) {
  const channelGlassTarget = useRef<React.ElementRef<typeof View> | null>(null);
  const { channelRailWidth, role, members, membersOpen, onToggleMembers, onChangeMemberRole, channelsExpanded, onToggleChannels, channelSearchOpen, onToggleChannelSearch, channelQuery, onChangeChannelQuery, collapsedChannelGroups, onToggleChannelGroup, channel, onSelectChannel, messages, messageAttachments, reactions, currentUserId, chatBusy, hasOlderMessages, olderBusy, onRefreshMessages, onLoadOlderMessages, onReply, onReact, onOpenAttachment } = props;
  const repCount = members.filter(member => member.role === 'Course rep').length;
  const groups = [
    { title: 'OFFICIAL', items: ['announcements'] },
    { title: 'COURSES', items: Object.keys(C) },
    { title: 'STUDY GROUPS', items: ['general-chat', 'exam-prep', 'assignments'] },
  ];
  const query = channelQuery.trim().toLowerCase();
  const labelFor = (item: string) => item === 'announcements' ? 'Announcements' : '# ' + item.toLowerCase();
  const detailFor = (item: string) => item === 'announcements' ? 'Official class updates' : C[item as keyof typeof C] || 'Study group';
  const visibleChannel = (item: string) => !query || item.toLowerCase().includes(query) || detailFor(item).toLowerCase().includes(query);
  const messageRows = messages.length === 0 && !chatBusy
    ? <View style={styles.hubEmpty}><MessageCircle size={23} color="#70869C" /><Text style={styles.hubEmptyTitle}>No messages yet</Text><Text style={styles.hubEmptyText}>Start the conversation in this channel.</Text></View>
    : messages.map(message => {
      const parent = message.reply_to_id ? messages.find(item => item.id === message.reply_to_id) || null : null;
      return <HubMessageRow key={message.id} message={message} parent={parent} attachments={messageAttachments.filter(item => item.message_id === message.id)} reactions={reactions.filter(item => item.message_id === message.id)} currentUserId={currentUserId} onReply={onReply} onReact={onReact} onOpenAttachment={onOpenAttachment} onEdit={props.onEditMessage} onDelete={props.onDeleteMessage} />;
    });
  const safeMessageRows = React.Children.toArray(messageRows).map((child, index) => typeof child === 'string' || typeof child === 'number' ? <Text key={'hub-message-text-' + index}>{String(child)}</Text> : child);
  return <View style={styles.hubScreen}>
      <View style={styles.hubIntro}><View style={styles.hubTitleLine}><Text style={styles.pageTitle}>Class hub</Text><View style={styles.hubActiveNow}><View style={styles.hubActiveDot} /><Text style={styles.hubActiveText}>Active now</Text></View></View><Text style={styles.muted}>{role === 'Student' ? 'Manage roles, view announcements, and discuss courses.' : role === 'Course rep' ? 'Manage class updates and discuss your courses.' : 'Manage class roles, announcements, and shared resources.'}</Text></View>
      <View style={styles.hubSummaryRow}><Pressable accessibilityRole="button" accessibilityLabel={`${members.length} members, ${repCount} course reps. Manage members`} accessibilityState={{ expanded: membersOpen }} onPress={onToggleMembers} style={[styles.hubMemberSummary, raisedGlass]}><GlassFinish /><Users size={18} color={blue} strokeWidth={2.1} /><Text numberOfLines={1} style={styles.hubMemberSummaryText}>{members.length} {members.length === 1 ? 'Member' : 'Members'}  ·  {repCount} {repCount === 1 ? 'Rep' : 'Reps'}  ·  Manage</Text>{membersOpen ? <ChevronUp size={18} color={blue} /> : <ChevronRight size={18} color={blue} />}</Pressable><Pressable accessibilityRole="button" accessibilityLabel={channelsExpanded ? 'Collapse channel panel' : 'Expand channel panel'} onPress={onToggleChannels} style={[styles.hubSettingsButton, raisedGlass]}><GlassFinish /><SlidersHorizontal size={19} color={blue} strokeWidth={1.9} /></Pressable></View>
      {membersOpen && <ScrollView style={styles.hubMemberList} nestedScrollEnabled showsVerticalScrollIndicator>{members.map(member => <View key={member.user_id} style={styles.hubMemberRow}><View style={styles.hubMemberAvatar}><Text style={styles.hubMemberAvatarText}>{(member.display_name || 'S').trim().slice(0, 1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.hubMemberName}>{member.display_name || 'Student'}</Text><Text style={styles.hubMemberRole}>{member.role}</Text></View>{role === 'Cohort admin' && <Pressable accessibilityRole="button" accessibilityLabel={'Change role for ' + (member.display_name || 'student')} onPress={() => onChangeMemberRole(member)} style={styles.hubMemberManage}><Text style={styles.link}>Change role</Text></Pressable>}</View>)}</ScrollView>}
      <View style={[styles.hubWorkspace, raisedGlass, { overflow: 'hidden' }]}><GlassFinish />
        <Animated.View style={[styles.hubChannelSidebar, { width: channelRailWidth, backgroundColor: 'rgba(34,57,82,0.87)', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(186,213,242,0.55)', overflow: 'hidden' }]}>
          <BlurTargetView ref={channelGlassTarget} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={['#52759a', '#192c43', '#345575']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          </BlurTargetView>
          <BlurView pointerEvents="none" blurTarget={channelGlassTarget} blurMethod="dimezisBlurView" intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
          <LinearGradient pointerEvents="none" colors={['rgba(211,232,255,0.26)', 'rgba(86,132,182,0.06)', 'rgba(160,199,235,0.19)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.hubSidebarHeader}>{channelsExpanded && <Text style={styles.hubSidebarTitle}>CHANNELS</Text>}{channelsExpanded && <Pressable accessibilityRole="button" accessibilityLabel="Search channels" onPress={onToggleChannelSearch} style={styles.hubSidebarIconButton}><Search size={18} color="#B9C8D8" /></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel={channelsExpanded ? 'Collapse channels' : 'Expand channels'} onPress={onToggleChannels} style={styles.hubSidebarIconButton}>{channelsExpanded ? <PanelLeftClose size={18} color="#B9C8D8" /> : <PanelLeftOpen size={18} color="#B9C8D8" />}</Pressable></View>
          {channelsExpanded ? <>{channelSearchOpen && <View style={styles.hubChannelSearch}><Search size={15} color="#9DAFC2" /><TextInput value={channelQuery} onChangeText={onChangeChannelQuery} placeholder="Find a channel" placeholderTextColor="#9DAFC2" style={styles.hubChannelSearchInput} accessibilityLabel="Find a channel" />
            </View>}<ScrollView style={styles.hubChannelList} contentContainerStyle={styles.hubChannelListContent} showsVerticalScrollIndicator={false}>{groups.map(group => { const visibleItems = group.items.filter(visibleChannel); if (!visibleItems.length) return null; const groupOpen = !collapsedChannelGroups.includes(group.title); return <View key={group.title} style={styles.hubChannelGroup}><Pressable accessibilityRole="button" accessibilityLabel={'Toggle ' + group.title.toLowerCase()} accessibilityState={{ expanded: groupOpen }} onPress={() => onToggleChannelGroup(group.title)} style={styles.hubChannelGroupHeader}><Text style={styles.hubChannelGroupTitle}>{group.title}</Text>{groupOpen ? <ChevronDown size={14} color="#8EA1B5" /> : <ChevronRight size={14} color="#8EA1B5" />}</Pressable>{groupOpen && visibleItems.map(item => { const selected = channel === item; const ChannelIcon = channelIcons[item] || Hash; return <Pressable key={item} accessibilityRole="button" accessibilityLabel={labelFor(item)} accessibilityState={{ selected }} onPress={() => onSelectChannel(item)} style={[styles.hubChannelItem, selected && { backgroundColor: 'rgba(102,157,211,0.28)', borderRadius: 12, borderWidth: 1, borderColor: '#7699b9', elevation: 4, shadowColor: '#426a90', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }]}><ChannelIcon size={17} color={selected ? 'white' : '#B8C6D5'} strokeWidth={1.9} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={[styles.hubChannelName, selected && styles.hubChannelNameOn]}>{labelFor(item)}</Text>{item !== 'announcements' && <Text numberOfLines={1} style={styles.hubChannelSub}>{detailFor(item)}</Text>}</View></Pressable>; })}</View>; })}</ScrollView></> : <ScrollView style={styles.hubSlimRail} contentContainerStyle={styles.hubSlimRailContent} showsVerticalScrollIndicator={false}>{groups.flatMap(group => group.items).map(item => { const selected = channel === item; const ChannelIcon = channelIcons[item] || Hash; return <Pressable key={item} accessibilityRole="button" accessibilityLabel={labelFor(item)} accessibilityState={{ selected }} onPress={() => onSelectChannel(item)} style={[styles.hubSlimChannel, selected && { backgroundColor: 'rgba(102,157,211,0.28)', borderWidth: 1, borderColor: '#7699b9', elevation: 4, shadowColor: '#426a90', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }]}><ChannelIcon size={18} color={selected ? 'white' : '#B9C8D8'} strokeWidth={2} />{null}</Pressable>; })}</ScrollView>}
        </Animated.View>
        <View style={styles.hubConversation}><View style={styles.hubConversationHeader}><View style={styles.hubConversationTitleRow}>{channel === 'announcements' ? <Megaphone size={18} color={blue} /> : <Hash size={18} color={blue} />}<Text numberOfLines={1} style={styles.hubConversationTitle}>{channel === 'announcements' ? 'announcements' : channel.toLowerCase()}</Text></View><View style={styles.hubConversationActions}><Pressable accessibilityRole="button" accessibilityLabel="Refresh conversation" onPress={onRefreshMessages} style={styles.hubConversationAction}><RefreshCw size={17} color={muted} /></Pressable>{!channelsExpanded && <Pressable accessibilityRole="button" accessibilityLabel="Expand channel panel" onPress={onToggleChannels} style={styles.hubConversationAction}><PanelLeftOpen size={17} color={muted} /></Pressable>}</View></View>
          {hasOlderMessages && <Pressable disabled={olderBusy} onPress={onLoadOlderMessages} style={styles.hubOlderMessages}><ArrowUp size={14} color={blue} /><Text style={styles.link}>{olderBusy ? 'Loading older…' : 'Load older messages'}</Text></Pressable>}
          {channel === 'announcements' && role === 'Student' && <Text style={styles.hubReadOnlyNote}>Only class reps and admins can post announcements. Select a course channel to message.</Text>}
          <ScrollView style={styles.hubMessageList} contentContainerStyle={styles.hubMessageContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{safeMessageRows}</ScrollView>
        </View>
      </View>
    </View>;
}

export function HubComposer({ blurTargetRef, keyboardVisible, replyTo, onCancelReply, pendingAttachments, onRemoveAttachment, chatBusy, channel, role, onPickAttachments, draft, onChangeDraft, onSendMessage }: HubComposerProps) {
  const canCompose = channel !== 'announcements' || role !== 'Student';
  return <View style={[styles.hubComposerAnchor, keyboardVisible && styles.hubComposerAnchorKeyboard]}><GlassSurface blurTarget={blurTargetRef} style={styles.hubComposerGlass}>
    {replyTo && <View style={styles.hubReplyPreview}><View style={{ flex: 1 }}><Text style={styles.hubReplyTitle}>Replying to {replyTo.cohort_members?.display_name || 'Classmate'}</Text><Text numberOfLines={1} style={styles.hubReplyText}>{replyTo.body}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={onCancelReply} style={styles.hubCancelReply}><X size={17} color={muted} /></Pressable></View>}
    {pendingAttachments.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pendingAttachmentRow}>{pendingAttachments.map((asset, index) => <View key={asset.uri + index} style={styles.pendingAttachment}><Text numberOfLines={1} style={styles.pendingAttachmentName}>{asset.name}</Text><Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + asset.name} onPress={() => onRemoveAttachment(index)}><X size={15} color={muted} strokeWidth={2.2} /></Pressable></View>)}</ScrollView>}
    <View style={styles.hubComposerRow}><Pressable accessibilityRole="button" accessibilityLabel="Add an attachment" disabled={chatBusy || !canCompose} onPress={onPickAttachments} style={styles.hubComposerPlus}><Plus size={23} color={ink} strokeWidth={1.9} /></Pressable><TextInput accessibilityLabel={replyTo ? 'Write a reply' : 'Write a message to ' + channel} editable={canCompose} value={draft} onChangeText={onChangeDraft} placeholder={canCompose ? (replyTo ? 'Write a reply…' : 'Message #' + (channel === 'announcements' ? 'announcements' : channel.toLowerCase()) + '…') : 'Announcements are managed by class reps'} placeholderTextColor="#788899" style={[styles.hubComposerInput, !canCompose && styles.hubComposerDisabledInput]} multiline /><Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!canCompose || chatBusy || (!draft.trim() && !pendingAttachments.length)} style={[styles.hubComposerSend, chatBusy && styles.disabled]} onPress={onSendMessage}><Send size={19} color="white" strokeWidth={2.2} /></Pressable></View>
  </GlassSurface></View>;
}
