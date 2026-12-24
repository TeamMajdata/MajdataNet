/** 私聊、广播和定向通知共用的请求体。 */
export interface SendMessageRequest {
  content: string;
}

export interface OnlineMessage {
  id: string;
  kind: 'private' | 'broadcast' | 'notification';
  senderId: string;
  recipientId: string | null;
  content: string;
  createdAt: string;
  isRead: boolean;
  /** 仅定向消息的发送者可以查看对方的已读状态。 */
  isReadByRecipient: boolean | null;
}
