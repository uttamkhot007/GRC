import { useState, useRef, useEffect } from "react";
import {
  Bot,
  User,
  Send,
  Sparkles,
  MessageSquare,
  Shield,
  AlertTriangle,
  HelpCircle,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/tenant-context";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

const suggestedQuestions = [
  { text: "What are our compliance gaps?", icon: Shield },
  { text: "Summarize GDPR requirements", icon: HelpCircle },
  { text: "List overdue risk assessments", icon: AlertTriangle },
  { text: "Generate SOX control recommendations", icon: Zap },
  { text: "Analyze vendor risk exposure", icon: AlertTriangle },
  { text: "HIPAA readiness checklist", icon: Shield },
];

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 max-w-[80%]" data-testid="typing-indicator">
      <div className="p-2 rounded-lg bg-muted shrink-0">
        <Bot className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="bg-muted rounded-lg rounded-tl-none px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:0ms]" />
          <span className="h-2 w-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
          <span className="h-2 w-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ message, index }: { message: ChatMessage; index: number }) {
  const isUser = message.role === "user";
  const timeStr = message.timestamp.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}
      data-testid={`chat-message-${index}`}
    >
      <div
        className={`p-2 rounded-lg shrink-0 ${
          isUser ? "bg-primary" : "bg-muted"
        }`}
      >
        {isUser ? (
          <User className={`h-4 w-4 ${isUser ? "text-primary-foreground" : "text-muted-foreground"}`} />
        ) : (
          <Bot className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <div
        className={`max-w-[75%] rounded-lg px-4 py-3 ${
          isUser
            ? "bg-primary text-primary-foreground rounded-tr-none"
            : "bg-muted rounded-tl-none"
        }`}
      >
        <p className="text-sm whitespace-pre-wrap" data-testid={`chat-content-${index}`}>
          {message.content}
        </p>
        <p
          className={`text-xs mt-1.5 ${
            isUser ? "text-primary-foreground/70" : "text-muted-foreground"
          }`}
          data-testid={`chat-timestamp-${index}`}
        >
          {timeStr}
        </p>
      </div>
    </div>
  );
}

export default function ComplianceAssistantPage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: trimmed,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/ai/compliance-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          context: "compliance",
          tenantId: currentTenantId,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const data = await response.json();

      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: data.response || data.message || "I'm sorry, I couldn't process that request.",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch {
      toast({
        title: "Error",
        description: "Failed to get AI response. Please try again.",
        variant: "destructive",
      });

      const errorMessage: ChatMessage = {
        role: "assistant",
        content:
          "I'm sorry, I encountered an error processing your request. Please try again.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const handleSuggestedClick = (question: string) => {
    sendMessage(question);
  };

  const complianceScore = 78;
  const recentAlerts = 12;
  const openFindings = 23;
  const pendingActions = 8;

  return (
    <div className="flex h-full" data-testid="compliance-assistant-page">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-3 p-4 border-b border-border">
          <div className="p-2 rounded-lg bg-primary/10">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-semibold" data-testid="text-page-title">
              AI Compliance Assistant
            </h1>
            <p className="text-xs text-muted-foreground">
              Ask questions about compliance, regulations, and risk
            </p>
          </div>
          <Badge variant="outline" className="ml-auto gap-1.5">
            <Sparkles className="h-3 w-3" />
            AI Powered
          </Badge>
        </div>

        <ScrollArea className="flex-1 p-4" ref={scrollRef} data-testid="chat-history">
          <div className="space-y-4 max-w-3xl mx-auto">
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center py-16 gap-6">
                <div className="p-4 rounded-full bg-primary/10">
                  <MessageSquare className="h-10 w-10 text-primary" />
                </div>
                <div className="text-center">
                  <h2 className="text-xl font-semibold mb-2" data-testid="text-welcome-heading">
                    How can I help with compliance?
                  </h2>
                  <p className="text-sm text-muted-foreground max-w-md">
                    Ask me about your compliance posture, regulatory requirements,
                    risk assessments, or control recommendations.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                  {suggestedQuestions.map((q, i) => {
                    const Icon = q.icon;
                    return (
                      <Button
                        key={i}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSuggestedClick(q.text)}
                        data-testid={`button-suggested-${i}`}
                      >
                        <Icon className="h-3.5 w-3.5 mr-1.5" />
                        {q.text}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <ChatBubble key={i} message={msg} index={i} />
            ))}

            {isLoading && <TypingIndicator />}
          </div>
        </ScrollArea>

        <div className="border-t border-border p-4">
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 max-w-3xl mx-auto"
            data-testid="form-chat-input"
          >
            <Input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask a compliance question..."
              disabled={isLoading}
              data-testid="input-chat-message"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!inputValue.trim() || isLoading}
              data-testid="button-send-message"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>

          {messages.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 mt-3 max-w-3xl mx-auto">
              {suggestedQuestions.slice(0, 3).map((q, i) => {
                const Icon = q.icon;
                return (
                  <Button
                    key={i}
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSuggestedClick(q.text)}
                    className="text-xs"
                    data-testid={`button-quick-suggest-${i}`}
                  >
                    <Icon className="h-3 w-3 mr-1" />
                    {q.text}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="hidden lg:flex flex-col w-72 border-l border-border p-4 gap-4" data-testid="side-panel">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Quick Stats
        </h3>

        <Card data-testid="card-compliance-score">
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-2">
            <CardTitle className="text-sm font-medium">Compliance Score</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <p className="text-3xl font-bold" data-testid="text-compliance-score">
              {complianceScore}%
            </p>
            <p className="text-xs text-muted-foreground mt-1">Across all frameworks</p>
            <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${complianceScore}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-recent-alerts">
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-2">
            <CardTitle className="text-sm font-medium">Recent Alerts</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <p className="text-3xl font-bold" data-testid="text-alert-count">
              {recentAlerts}
            </p>
            <p className="text-xs text-muted-foreground mt-1">In the last 7 days</p>
          </CardContent>
        </Card>

        <Card data-testid="card-open-findings">
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-2">
            <CardTitle className="text-sm font-medium">Open Findings</CardTitle>
            <HelpCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <p className="text-3xl font-bold" data-testid="text-findings-count">
              {openFindings}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Require attention</p>
          </CardContent>
        </Card>

        <Card data-testid="card-pending-actions">
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-2">
            <CardTitle className="text-sm font-medium">Pending Actions</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <p className="text-3xl font-bold" data-testid="text-pending-count">
              {pendingActions}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting completion</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
