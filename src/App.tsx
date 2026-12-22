import React, { useState, useCallback, useRef } from "react";
import { 
  Upload, 
  Image as ImageIcon, 
  Copy, 
  Check, 
  Download, 
  Settings2, 
  Key, 
  Trash2, 
  FileText, 
  Plus,
  Loader2,
  ExternalLink,
  Sparkles,
  Sun,
  Moon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Toaster, toast } from "sonner";
import Papa from "papaparse";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { geminiService, MetadataResult } from "@/lib/gemini";

interface ProcessedImage {
  id: string;
  file: File;
  preview: string;
  metadata?: MetadataResult;
  prompt?: string;
  status: "idle" | "processing" | "completed" | "error";
  promptStatus: "idle" | "processing" | "completed" | "error";
  error?: string;
}

const API_KEYS_STORAGE_KEY = "stockgenie.geminiApiKeys.v1";
const ENV_GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();

const parseApiKeys = (value: string): string[] =>
  Array.from(
    new Set(
      value
        .split(/[\s,]+/)
        .map((key) => key.trim())
        .filter(Boolean)
    )
  );

const loadSavedApiKeys = (): string[] => {
  try {
    const saved = window.localStorage.getItem(API_KEYS_STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed)
      ? parseApiKeys(parsed.filter((key) => typeof key === "string").join("\n"))
      : [];
  } catch {
    return [];
  }
};

const maskApiKey = (key: string) => `••••${key.slice(-4)}`;

const CircularProgress = ({ progress }: { progress: number }) => {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px] z-10">
      <div className="relative flex items-center justify-center">
        <svg className="w-24 h-24 transform -rotate-90">
          <circle
            className="text-white/20"
            strokeWidth="6"
            stroke="currentColor"
            fill="transparent"
            r={radius}
            cx="48"
            cy="48"
          />
          <circle
            className="text-white transition-all duration-300 ease-out"
            strokeWidth="6"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            stroke="currentColor"
            fill="transparent"
            r={radius}
            cx="48"
            cy="48"
          />
        </svg>
        <span className="absolute text-white font-bold text-lg">{Math.round(progress)}%</span>
      </div>
    </div>
  );
};

const ImagePreview = ({ 
  img, 
  activeMode, 
  onRemove 
}: { 
  img: ProcessedImage; 
  activeMode: "metadata" | "prompt";
  onRemove: (id: string) => void;
}) => {
  const [simulatedProgress, setSimulatedProgress] = useState(0);
  const isProcessing = (activeMode === "metadata" ? img.status : img.promptStatus) === "processing";

  React.useEffect(() => {
    let interval: any;
    if (isProcessing) {
      setSimulatedProgress(0);
      interval = setInterval(() => {
        setSimulatedProgress((prev) => {
          if (prev >= 95) return prev;
          return prev + Math.random() * 15;
        });
      }, 400);
    } else {
      setSimulatedProgress(0);
    }
    return () => clearInterval(interval);
  }, [isProcessing]);

  return (
    <div className="w-full md:w-48 h-48 relative group shrink-0">
      <img 
        src={img.preview} 
        alt="Preview" 
        className="w-full h-full object-cover"
        referrerPolicy="no-referrer"
      />
      
      {isProcessing && <CircularProgress progress={simulatedProgress} />}

      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-20">
        <Button 
          variant="destructive" 
          size="icon" 
          className="rounded-full"
          onClick={() => onRemove(img.id)}
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default function App() {
  const [images, setImages] = useState<ProcessedImage[]>([]);
  const [apiKeys, setApiKeys] = useState<string[]>(loadSavedApiKeys);
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [titleWordCount, setTitleWordCount] = useState(10);
  const [keywordCount, setKeywordCount] = useState(43);
  const [activeMode, setActiveMode] = useState<"metadata" | "prompt">("metadata");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const apiKeyCardRef = useRef<HTMLDivElement>(null);
  const apiKeyPasteRef = useRef<HTMLInputElement>(null);
  const hasApiKey = apiKeys.length > 0 || ENV_GEMINI_API_KEY.length > 0;

  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.1);
    } catch (e) {
      console.error("Audio error:", e);
    }
  };

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    if (newTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // Sync theme on mount
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Keep the service and browser storage in sync with the user's own keys.
  React.useEffect(() => {
    geminiService.setKeys(
      apiKeys.length > 0 ? apiKeys : ENV_GEMINI_API_KEY ? [ENV_GEMINI_API_KEY] : []
    );
    try {
      if (apiKeys.length > 0) {
        window.localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(apiKeys));
      } else {
        window.localStorage.removeItem(API_KEYS_STORAGE_KEY);
      }
    } catch {
      // Storage can be unavailable (private mode); keys still work for this session.
    }
  }, [apiKeys]);

  const focusApiKeySettings = () => {
    apiKeyCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => apiKeyPasteRef.current?.focus(), 350);
  };

  const requireApiKey = () => {
    if (hasApiKey) return true;
    toast.error("Add your own Gemini API key first — paste it in the API Key box.");
    focusApiKeySettings();
    return false;
  };

  const saveApiKeys = () => {
    const keys = parseApiKeys(apiKeyDraft);
    if (keys.length === 0) {
      toast.error("Paste your Gemini API key first.");
      apiKeyPasteRef.current?.focus();
      return;
    }
    setApiKeys(keys);
    setApiKeyDraft("");
    toast.success(
      `${keys.length} API key${keys.length === 1 ? "" : "s"} saved in this browser`
    );
  };

  const clearApiKeys = () => {
    setApiKeys([]);
    setApiKeyDraft("");
    toast.success("Saved API keys removed from this browser");
  };

  // Handle Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    const newImages: ProcessedImage[] = files.map((file) => ({
      id: Math.random().toString(36).substring(7),
      file,
      preview: URL.createObjectURL(file),
      status: "idle",
      promptStatus: "idle",
    }));
    setImages((prev) => [...prev, ...newImages]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Handle API Key File Upload
  const handleKeyUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const keys = parseApiKeys(content);
      if (keys.length === 0) {
        toast.error("No API keys found in that file.");
        return;
      }
      setApiKeys(keys);
      toast.success(
        `Loaded ${keys.length} API key${keys.length === 1 ? "" : "s"} and saved in this browser`
      );
    };
    reader.readAsText(file);
    if (keyInputRef.current) keyInputRef.current.value = "";
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(",")[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const processMetadata = async (id: string): Promise<boolean> => {
    if (!requireApiKey()) return false;
    const img = images.find((i) => i.id === id);
    if (!img || img.status === "processing") return false;

    setImages((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status: "processing", error: undefined } : i))
    );

    try {
      const base64 = await fileToBase64(img.file);
      const result = await geminiService.generateMetadata(
        base64,
        img.file.type,
        titleWordCount,
        keywordCount
      );

      setImages((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, status: "completed", metadata: result } : i
        )
      );
      playBeep();
      return true;
    } catch (error: any) {
      console.error(error);
      setImages((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, status: "error", error: error.message || "Failed to generate" } : i
        )
      );
      toast.error(`Error processing ${img.file.name}: ${error.message}`);
      return false;
    }
  };

  const processPrompt = async (id: string): Promise<boolean> => {
    if (!requireApiKey()) return false;
    const img = images.find((i) => i.id === id);
    if (!img || img.promptStatus === "processing") return false;

    setImages((prev) =>
      prev.map((i) => (i.id === id ? { ...i, promptStatus: "processing" } : i))
    );

    try {
      const base64 = await fileToBase64(img.file);
      const result = await geminiService.generateAIPrompt(base64, img.file.type);

      setImages((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, promptStatus: "completed", prompt: result } : i
        )
      );
      playBeep();
      return true;
    } catch (error: any) {
      console.error(error);
      setImages((prev) =>
        prev.map((i) => (i.id === id ? { ...i, promptStatus: "error" } : i))
      );
      toast.error(`Error generating prompt for ${img.file.name}: ${error.message}`);
      return false;
    }
  };

  // One button generates for every uploaded image: images without a result
  // first; if all already have one, it regenerates all of them.
  const processAll = async () => {
    if (isProcessingAll || images.length === 0) return;
    if (!requireApiKey()) return;
    const pending = images.filter((img) => img.status !== "completed");
    const targets = pending.length > 0 ? pending : images;

    setIsProcessingAll(true);
    setTotalToProcess(targets.length);
    setProcessedCount(0);

    let done = 0;
    let succeeded = 0;
    for (const img of targets) {
      if (await processMetadata(img.id)) succeeded++;
      done++;
      setProcessedCount(done);
    }

    setIsProcessingAll(false);
    if (succeeded === targets.length) {
      toast.success(`Metadata generated for all ${targets.length} image${targets.length === 1 ? "" : "s"}!`);
    } else {
      toast.error(
        `Metadata generated for ${succeeded} of ${targets.length} images — failed ones are marked ERROR, press Generate Metadata to retry them.`
      );
    }
  };

  const processAllPrompts = async () => {
    if (isProcessingAll || images.length === 0) return;
    if (!requireApiKey()) return;
    const pending = images.filter((img) => img.promptStatus !== "completed");
    const targets = pending.length > 0 ? pending : images;

    setIsProcessingAll(true);
    setTotalToProcess(targets.length);
    setProcessedCount(0);

    let done = 0;
    let succeeded = 0;
    for (const img of targets) {
      if (await processPrompt(img.id)) succeeded++;
      done++;
      setProcessedCount(done);
    }

    setIsProcessingAll(false);
    if (succeeded === targets.length) {
      toast.success(`AI prompts generated for all ${targets.length} image${targets.length === 1 ? "" : "s"}!`);
    } else {
      toast.error(
        `AI prompts generated for ${succeeded} of ${targets.length} images — failed ones are marked ERROR, press the button again to retry them.`
      );
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    toast.success("Copied to clipboard");
  };

  const downloadCSV = () => {
    const completed = images.filter((img) => img.status === "completed" && img.metadata);
    if (completed.length === 0) {
      toast.error("No completed metadata to export");
      return;
    }

    const data = completed.map((img) => ({
      Filename: img.file.name,
      Title: img.metadata?.title,
      Keywords: img.metadata?.keywords.join(", "),
    }));

    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "adobe_stock_metadata.csv");
    link.click();
  };

  const downloadPrompts = () => {
    const completed = images.filter((img) => img.promptStatus === "completed" && img.prompt);
    if (completed.length === 0) {
      toast.error("No prompts to export");
      return;
    }

    const content = completed
      .map((img) => `File: ${img.file.name}\nPrompt: ${img.prompt}\n\n`)
      .join("");
    
    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "image_prompts.txt");
    link.click();
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const clearAll = () => {
    setImages([]);
    toast.success("All images cleared");
  };

  const clearMetadata = (id: string) => {
    setImages((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, status: "idle", metadata: undefined, promptStatus: "idle", prompt: undefined } : i
      )
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans p-4 md:p-8 transition-colors duration-300">
      <Toaster position="top-right" />
      
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-foreground">StockGenie</h1>
            <p className="text-muted-foreground mt-1">Adobe Stock Metadata & AI Prompt Generator</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="mr-2"
            >
              {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </Button>
            <div className="flex bg-card rounded-lg p-1 border border-border mr-2">
              <Button 
                variant={activeMode === "metadata" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveMode("metadata")}
                className="h-8 px-3"
              >
                Metadata
              </Button>
              <Button 
                variant={activeMode === "prompt" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveMode("prompt")}
                className="h-8 px-3"
              >
                AI Prompt
              </Button>
            </div>
            <Button
              variant="outline"
              className="bg-card border-border hover:bg-accent"
              onClick={focusApiKeySettings}
            >
              <Key className="w-4 h-4 mr-2" />
              {apiKeys.length > 0
                ? `${apiKeys.length} key${apiKeys.length === 1 ? "" : "s"} saved ${maskApiKey(apiKeys[0])}`
                : ENV_GEMINI_API_KEY
                  ? "API key ready"
                  : "Add your API key"}
            </Button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div 
            key={activeMode}
            initial={{ opacity: 0, rotateY: 15, perspective: 1000 }}
            animate={{ opacity: 1, rotateY: 0, perspective: 1000 }}
            exit={{ opacity: 0, rotateY: -15, perspective: 1000 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8"
          >
            {/* Controls Panel */}
          <aside className="lg:col-span-4 space-y-6">
            <div ref={apiKeyCardRef}>
              <Card className="border-none shadow-sm bg-card">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Key className="w-5 h-5" />
                    Your Gemini API Key
                  </CardTitle>
                  <CardDescription>
                    Use your own key. It is stored only in this browser and sent
                    only to Google's Gemini API.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {apiKeys.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-green-700 dark:text-green-400">
                        {apiKeys.length} key{apiKeys.length === 1 ? "" : "s"} saved{" "}
                        {maskApiKey(apiKeys[0])}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {apiKeys.map((key) => (
                          <span
                            key={key}
                            className="text-[11px] bg-muted px-2 py-0.5 rounded font-mono"
                          >
                            {maskApiKey(key)}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Paste new key(s) below to replace them, or remove the saved
                        key(s) from this browser.
                      </p>
                    </div>
                  ) : ENV_GEMINI_API_KEY ? (
                    <p className="text-sm font-medium text-green-700 dark:text-green-400">
                      A key from your local .env.local is ready to use. You can also
                      paste your own key below to save it in this browser.
                    </p>
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-100 dark:border-amber-900/50 space-y-2">
                      <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
                        No API key yet. Get a free Gemini API key from Google AI
                        Studio, then paste it here.
                      </p>
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-amber-900 dark:text-amber-100 underline underline-offset-4"
                      >
                        Get a free key at aistudio.google.com/apikey
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="gemini-api-key">Paste your Gemini API key</Label>
                    <Input
                      id="gemini-api-key"
                      ref={apiKeyPasteRef}
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="AIza… (multiple keys: comma-separated)"
                      value={apiKeyDraft}
                      onChange={(e) => setApiKeyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveApiKeys();
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Multiple keys are rotated automatically if one hits its limit.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button className="w-full" onClick={saveApiKeys}>
                      <Key className="w-4 h-4 mr-2" />
                      Save key
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => keyInputRef.current?.click()}
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      Upload .txt
                    </Button>
                  </div>
                  <input
                    type="file"
                    ref={keyInputRef}
                    className="hidden"
                    accept=".txt"
                    onChange={handleKeyUpload}
                  />

                  {apiKeys.length > 0 && (
                    <Button
                      variant="outline"
                      className="w-full text-red-500 hover:text-red-600 border-red-100 hover:border-red-200"
                      onClick={clearApiKeys}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Remove saved keys
                    </Button>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="border-none shadow-sm bg-card">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Settings2 className="w-5 h-5" />
                  {activeMode === "metadata" ? "Metadata Settings" : "AI Prompt Settings"}
                </CardTitle>
                <CardDescription>
                  {activeMode === "metadata" 
                    ? "Configure how metadata is generated" 
                    : "Configure AI prompt generation"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {activeMode === "metadata" && (
                  <>
                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <Label>Title Word Count</Label>
                        <span className="text-sm font-medium text-muted-foreground">{titleWordCount} words</span>
                      </div>
                      <Slider 
                        value={[titleWordCount]} 
                        onValueChange={(v) => setTitleWordCount(Array.isArray(v) ? v[0] : v)} 
                        max={25} 
                        min={5} 
                        step={1} 
                      />
                    </div>

                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <Label>Keywords Count</Label>
                        <span className="text-sm font-medium text-muted-foreground">{keywordCount} keywords</span>
                      </div>
                      <Slider 
                        value={[keywordCount]} 
                        onValueChange={(v) => setKeywordCount(Array.isArray(v) ? v[0] : v)} 
                        max={50} 
                        min={5} 
                        step={1} 
                      />
                    </div>
                  </>
                )}

                {activeMode === "prompt" && (
                  <div className="p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-100 dark:border-blue-900/50">
                    <p className="text-sm text-blue-700 dark:text-blue-300 leading-relaxed">
                      AI Prompt generation will analyze the image and create a detailed description for recreation.
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  <Button 
                    className="w-full bg-primary text-primary-foreground hover:opacity-90"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Images
                  </Button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    multiple 
                    accept="image/*" 
                    onChange={handleImageUpload} 
                  />
                  
                  {/* The single main action: generate for ALL uploaded images */}
                  <Button
                    size="lg"
                    className="w-full h-14 text-base font-semibold shadow-sm"
                    disabled={images.length === 0 || isProcessingAll}
                    onClick={activeMode === "metadata" ? processAll : processAllPrompts}
                  >
                    {isProcessingAll ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        {activeMode === "metadata" ? "Generating" : "Generating prompts"}{" "}
                        {processedCount}/{totalToProcess}…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-5 h-5 mr-2" />
                        {activeMode === "metadata" ? "Generate Metadata" : "Generate AI Prompts"}
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-center text-muted-foreground -mt-1">
                    {images.length === 0
                      ? "Add images first, then generate metadata for all of them in one click."
                      : activeMode === "metadata"
                        ? images.every((img) => img.status === "completed")
                          ? "All images already have metadata — this regenerates all of them."
                          : `Generates title & keywords for all ${images.length} uploaded image${images.length === 1 ? "" : "s"} that don't have metadata yet, in one click.`
                        : images.every((img) => img.promptStatus === "completed")
                          ? "All images already have a prompt — this regenerates all of them."
                          : "Generates an AI prompt for every image that doesn't have one yet."}
                  </p>
                  <Button
                    variant="outline"
                    className="w-full text-red-500 hover:text-red-600 border-red-100 hover:border-red-200"
                    disabled={images.length === 0 || isProcessingAll}
                    onClick={clearAll}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Clear All
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Download className="w-5 h-5" />
                  Export Options
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {images.some(img => img.metadata) && (
                  <Button 
                    variant="outline" 
                    className="w-full justify-start bg-card border-border hover:bg-accent"
                    onClick={downloadCSV}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Download Adobe Stock CSV
                  </Button>
                )}
                {images.some(img => img.prompt) && (
                  <Button 
                    variant="outline" 
                    className="w-full justify-start bg-card border-border hover:bg-accent"
                    onClick={downloadPrompts}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Download AI Prompts (TXT)
                  </Button>
                )}
              </CardContent>
            </Card>
          </aside>

          {/* Main Content Area */}
          <main className="lg:col-span-8 space-y-6">
            {isProcessingAll && (
              <Card className="border-none shadow-sm bg-card p-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span>
                      {activeMode === "metadata" ? "Generating metadata" : "Generating AI prompts"}{" "}
                      {processedCount}/{totalToProcess}…
                    </span>
                    <span>{Math.round((processedCount / totalToProcess) * 100) || 0}%</span>
                  </div>
                  <Progress value={(processedCount / totalToProcess) * 100} className="h-2" />
                </div>
              </Card>
            )}

            {images.length === 0 ? (
              <div 
                className="h-[400px] border-2 border-dashed border-border rounded-2xl flex flex-col items-center justify-center text-muted-foreground bg-card/50 cursor-pointer hover:bg-card/80 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-12 h-12 mb-4 opacity-20" />
                <p className="text-lg font-medium">Drag and drop images here</p>
                <p className="text-sm">or click to browse files</p>
              </div>
            ) : (
              <ScrollArea className="h-[calc(100vh-200px)] pr-4">
                <div className="space-y-4">
                  <AnimatePresence mode="popLayout">
                    {images.map((img) => (
                      <motion.div
                        key={img.id}
                        layout
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                      >
                        <Card className="border-none shadow-sm overflow-hidden bg-card">
                          <div className="flex flex-col md:flex-row">
                            <ImagePreview 
                              img={img} 
                              activeMode={activeMode} 
                              onRemove={removeImage} 
                            />
                            
                            <div className="flex-1 p-6 space-y-4">
                              <div className="flex items-start justify-between">
                                <div>
                                  <h3 className="font-semibold text-lg truncate max-w-[300px]">
                                    {img.file.name}
                                  </h3>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                      (activeMode === "metadata" ? img.status : img.promptStatus) === "completed" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                                      (activeMode === "metadata" ? img.status : img.promptStatus) === "processing" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" :
                                      (activeMode === "metadata" ? img.status : img.promptStatus) === "error" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" :
                                      "bg-muted text-muted-foreground"
                                    }`}>
                                      {(activeMode === "metadata" ? img.status : img.promptStatus).toUpperCase()}
                                    </span>
                                    {img.status === "error" && activeMode === "metadata" && (
                                      <span className="text-xs text-red-500 truncate max-w-[200px]">
                                        {img.error}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  {activeMode === "metadata" ? (
                                    <>
                                      {img.status === "completed" && (
                                        <Button size="sm" variant="outline" onClick={() => processMetadata(img.id)}>
                                          Regenerate
                                        </Button>
                                      )}
                                      {img.status === "idle" || img.status === "error" ? (
                                        <Button size="sm" onClick={() => processMetadata(img.id)}>
                                          Generate Metadata
                                        </Button>
                                      ) : img.status === "processing" ? (
                                        <Button size="sm" disabled>
                                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                          Processing...
                                        </Button>
                                      ) : null}
                                    </>
                                  ) : (
                                    <>
                                      {img.promptStatus === "completed" && (
                                        <Button size="sm" variant="outline" onClick={() => processPrompt(img.id)}>
                                          Regenerate
                                        </Button>
                                      )}
                                      {img.promptStatus === "idle" || img.promptStatus === "error" ? (
                                        <Button size="sm" onClick={() => processPrompt(img.id)}>
                                          Generate Prompt
                                        </Button>
                                      ) : img.promptStatus === "processing" ? (
                                        <Button size="sm" disabled>
                                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                          Generating...
                                        </Button>
                                      ) : null}
                                    </>
                                  )}
                                  <Button size="sm" variant="ghost" onClick={() => clearMetadata(img.id)}>
                                    Clear
                                  </Button>
                                </div>
                              </div>

                              <Tabs value={activeMode} onValueChange={(v) => setActiveMode(v as any)} className="w-full">
                                <TabsList className="grid w-full grid-cols-2 mb-4">
                                  <TabsTrigger value="metadata">Metadata</TabsTrigger>
                                  <TabsTrigger value="prompt">AI Prompt</TabsTrigger>
                                </TabsList>
                                
                                <TabsContent value="metadata" className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-500">
                                  {img.metadata ? (
                                    <>
                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Title</Label>
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-6 w-6"
                                            onClick={() => copyToClipboard(img.metadata!.title, `${img.id}-title`)}
                                          >
                                            {copiedId === `${img.id}-title` ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                                          </Button>
                                        </div>
                                        <p className="text-sm font-medium leading-tight">{img.metadata.title}</p>
                                      </div>

                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Keywords</Label>
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-6 w-6"
                                            onClick={() => copyToClipboard(img.metadata!.keywords.join(", "), `${img.id}-keywords`)}
                                          >
                                            {copiedId === `${img.id}-keywords` ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                                          </Button>
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                          {img.metadata.keywords.map((kw, i) => (
                                            <span key={i} className="text-[10px] bg-muted px-2 py-0.5 rounded">
                                              {kw}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    </>
                                  ) : (
                                    <div className="text-center py-8 text-sm text-muted-foreground">
                                      No metadata generated yet.
                                    </div>
                                  )}
                                </TabsContent>

                                <TabsContent value="prompt" className="animate-in fade-in slide-in-from-top-2 duration-500">
                                  {img.prompt ? (
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between">
                                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">AI Generation Prompt</Label>
                                        <div className="flex gap-1">
                                          <Button size="xs" variant="outline" className="h-6 text-[10px]" onClick={() => processPrompt(img.id)}>
                                            Regenerate
                                          </Button>
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-6 w-6"
                                            onClick={() => copyToClipboard(img.prompt!, `${img.id}-prompt`)}
                                          >
                                            {copiedId === `${img.id}-prompt` ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                                          </Button>
                                        </div>
                                      </div>
                                      <div className="p-3 bg-muted rounded-lg border border-border">
                                        <p className="text-xs text-foreground leading-relaxed italic">
                                          {img.prompt}
                                        </p>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-center py-8 space-y-4">
                                      <p className="text-sm text-muted-foreground">No AI prompt generated yet.</p>
                                      <Button 
                                        size="sm" 
                                        variant="secondary" 
                                        onClick={() => processPrompt(img.id)}
                                        disabled={img.promptStatus === "processing"}
                                      >
                                        {img.promptStatus === "processing" ? (
                                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        ) : (
                                          <Plus className="w-4 h-4 mr-2" />
                                        )}
                                        Generate AI Prompt
                                      </Button>
                                    </div>
                                  )}
                                </TabsContent>
                              </Tabs>
                            </div>
                          </div>
                        </Card>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </ScrollArea>
            )}
          </main>
        </motion.div>
      </AnimatePresence>
      </div>
    </div>
  );
}
