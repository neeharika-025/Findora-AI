"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bot, MessageCircle, Send, Sparkles, X } from "lucide-react";
import { useAuth } from "@/lib/auth/demoAuth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getSimpleConversationReply } from "@/lib/chat/simpleReplies";
import styles from "./FindoraChatbot.module.css";

type MessageRole = "user" | "assistant";

interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  retryQuestion?: string;
}

const TEMPORARY_ERROR_MESSAGE =
  "I'm temporarily unable to process your request. Please try again in a moment.";
const GENERAL_ERROR_MESSAGE =
  "I couldn't access your submissions right now. Please try again.";
const SIGN_IN_ERROR_MESSAGE =
  "Your sign-in session has expired. Please sign in again.";
const WELCOME_MESSAGE =
  "Hi! I'm your Findora AI Assistant. I can help you track your lost and found submissions and answer questions about your reports. How can I help you today?";

const SUGGESTED_QUESTIONS = [
  "What is the status of my lost item?",
  "Show my recent submissions.",
  "Have there been any updates to my reports?",
  "How many items have I submitted?",
  "Did anyone find my lost item?",
];

export function FindoraChatbot() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "assistant", content: WELCOME_MESSAGE },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const currentUserIdRef = useRef(user.id);

  useEffect(() => {
    currentUserIdRef.current = user.id;
    requestRef.current?.abort();
    setLoading(false);
    setMessages([{ id: "welcome", role: "assistant", content: WELCOME_MESSAGE }]);
    setInput("");
  }, [user.id, user.mode]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [isOpen, messages, loading]);

  const sendQuestion = async (question: string) => {
    const content = question.trim();
    if (!content || loading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
    };
    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setInput("");

    const simpleReply = getSimpleConversationReply(content);
    if (simpleReply) {
      setMessages([
        ...conversation,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: simpleReply,
        },
      ]);
      return;
    }

    if (user.mode !== "google") {
      setMessages([
        ...conversation,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content:
            "Please sign in with Google first so I can securely look up your own submissions.",
        },
      ]);
      return;
    }

    const firebaseUser = getFirebaseAuth()?.currentUser;
    if (!firebaseUser || firebaseUser.uid !== user.id) {
      setMessages([
        ...conversation,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Your sign-in session isn’t ready. Please sign in again.",
        },
      ]);
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    const requestedUserId = user.id;
    setLoading(true);
    try {
      const token = await firebaseUser.getIdToken();
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messages: conversation.slice(-20) }),
        signal: controller.signal,
      });
      const data = (await response.json()) as {
        reply?: string;
        code?: string;
      };
      if (!response.ok) {
        const message =
          response.status === 503 && data.code === "GEMINI_UNAVAILABLE"
            ? TEMPORARY_ERROR_MESSAGE
            : response.status === 401
            ? SIGN_IN_ERROR_MESSAGE
            : GENERAL_ERROR_MESSAGE;
        throw new Error(message);
      }
      if (currentUserIdRef.current !== requestedUserId) return;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.reply || "I couldn’t find an answer. Please try rephrasing.",
        },
      ]);
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError") ||
        currentUserIdRef.current !== requestedUserId
      ) {
        return;
      }
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content:
            error instanceof Error &&
            (error.message === TEMPORARY_ERROR_MESSAGE ||
              error.message === SIGN_IN_ERROR_MESSAGE ||
              error.message === GENERAL_ERROR_MESSAGE)
              ? error.message
              : GENERAL_ERROR_MESSAGE,
          retryQuestion: content,
        },
      ]);
    } finally {
      if (currentUserIdRef.current === requestedUserId) {
        setLoading(false);
        requestRef.current = null;
      }
    }
  };

  return (
    <div className={styles.widget}>
      {isOpen && (
        <section
          className={styles.chatWindow}
          role="dialog"
          aria-label="Findora AI Assistant"
        >
          <header className={styles.chatHeader}>
            <span className={styles.assistantAvatar}>
              <Bot size={19} />
            </span>
            <div className={styles.headerText}>
              <strong>Findora AI Assistant</strong>
              <span>
                <i /> Here to help with your reports
              </span>
            </div>
            <button
              type="button"
              className={styles.closeButton}
              aria-label="Close assistant"
              onClick={() => setIsOpen(false)}
            >
              <X size={18} />
            </button>
          </header>

          <div className={styles.messageList} aria-live="polite">
            {messages.map((message) => (
              <div
                className={`${styles.messageRow} ${
                  message.role === "user" ? styles.userMessageRow : ""
                }`}
                key={message.id}
              >
                {message.role === "assistant" && (
                  <span className={styles.messageAvatar}>
                    <Sparkles size={13} />
                  </span>
                )}
                <p
                  className={`${styles.messageBubble} ${
                    message.role === "user" ? styles.userBubble : styles.assistantBubble
                  }`}
                >
                  {message.content}
                </p>
                {message.retryQuestion && (
                  <button
                    type="button"
                    className={styles.retryButton}
                    onClick={() => void sendQuestion(message.retryQuestion ?? "")}
                    disabled={loading}
                  >
                    Try again
                  </button>
                )}
              </div>
            ))}

            {messages.length === 1 && (
              <div className={styles.suggestions}>
                <span>Try asking</span>
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    type="button"
                    key={question}
                    onClick={() => void sendQuestion(question)}
                    disabled={loading}
                  >
                    {question}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className={styles.messageRow}>
                <span className={styles.messageAvatar}>
                  <Sparkles size={13} />
                </span>
                <div className={`${styles.messageBubble} ${styles.assistantBubble} ${styles.typing}`}>
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              void sendQuestion(input);
            }}
          >
            <input
              aria-label="Message Findora AI Assistant"
              placeholder="Ask about your reports..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={1200}
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={loading || !input.trim()}
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`${styles.launcher} ${isOpen ? styles.launcherOpen : ""}`}
        aria-label={isOpen ? "Close Findora AI Assistant" : "Open Findora AI Assistant"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X size={22} /> : <MessageCircle size={23} />}
      </button>
    </div>
  );
}
