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
  Sun,
  Moon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Toaster, toast } from "sonner";

import {
  ADOBE_STOCK_CATEGORIES,
  downloadAdobeStockCsv,
} from "@/lib/adobeStockCsv";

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
  const [apiKeys, setApiKeys] = useState<string[]>([]);
  const [titleWordCount, setTitleWordCount] = useState(10);
  const [keywordCount, setKeywordCount] = useState(43);
  const [activeMode, setActiveMode] = useState<"metadata" | "prompt">("metadata");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);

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
      const keys = content.split(/\r?\n/).map(k => k.trim()).filter(k => k.length > 0);
      setApiKeys(keys);
      geminiService.setKeys(keys);
      toast.success(`Loaded ${keys.length} API keys`);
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

  const processMetadata = async (id: string) => {
    const img = images.find((i) => i.id === id);
    if (!img || img.status === "processing") return;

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
    } catch (error: any) {
      console.error(error);
      setImages((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, status: "error", error: error.message || "Failed to generate" } : i
        )
      );
      toast.error(`Error processing ${img.file.name}: ${error.message}`);
    }
  };

  const processPrompt = async (id: string) => {
    const img = images.find((i) => i.id === id);
    if (!img || img.promptStatus === "processing") return;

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
    } catch (error: any) {
      console.error(error);
      setImages((prev) =>
        prev.map((i) => (i.id === id ? { ...i, promptStatus: "error" } : i))
      );
      toast.error(`Error generating prompt for ${img.file.name}: ${error.message}`);
    }
  };

  const processAll = async () => {
    const idleImages = images.filter((img) => img.status !== "completed");
    if (idleImages.length === 0) return;

    setIsProcessingAll(true);
    setTotalToProcess(idleImages.length);
    setProcessedCount(0);
    
    let count = 0;
    for (const img of idleImages) {
      await processMetadata(img.id);
      count++;
      setProcessedCount(count);
    }
    
    setIsProcessingAll(false);
    toast.success("All images processed!");
  };

  const processAllPrompts = async () => {
    const idleImages = images.filter((img) => img.promptStatus !== "completed");
    if (idleImages.length === 0) return;

    setIsProcessingAll(true);
    setTotalToProcess(idleImages.length);
    setProcessedCount(0);
    
    let count = 0;
    for (const img of idleImages) {
      await processPrompt(img.id);
      count++;
      setProcessedCount(count);
    }
    
    setIsProcessingAll(false);
    toast.success("All prompts generated!");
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

    const rows = completed.map((img) => ({
      filename: img.file.name,
      title: img.metadata?.title ?? "",
      keywords: img.metadata?.keywords ?? [],
      category: categoryId || undefined,
    }));

    downloadAdobeStockCsv(rows, "adobe_stock_metadata.csv");
    toast.success(`Adobe Stock CSV exported (${rows.length} rows)`);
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
    <div className="relative min-h-screen text-foreground font-sans p-4 md:p-8 transition-colors duration-300 overflow-hidden">
      {/* Ambient liquid-glass blobs */}
      <div
        aria-hidden
        className="liquid-blob"
        style={{
          width: 520,
          height: 520,
          top: -120,
          left: -120,
          background: "radial-gradient(circle at 30% 30%, #8ab4ff, transparent 60%)",
        }}
      />
      <div
        aria-hidden
        className="liquid-blob"
        style={{
          width: 600,
          height: 600,
          top: "30%",
          right: -160,
          background: "radial-gradient(circle at 70% 30%, #ffb8c7, transparent 60%)",
          animationDelay: "4s",
        }}
      />
      <div
        aria-hidden
        className="liquid-blob"
        style={{
          width: 460,
          height: 460,
          bottom: -140,
          left: "40%",
          background: "radial-gradient(circle at 40% 40%, #a5f3fc, transparent 60%)",
          animationDelay: "8s",
        }}
      />

      <Toaster position="top-right" toastOptions={{ className: "glass" }} />

      <div className="relative z-10 max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-br from-foreground via-foreground to-foreground/60 bg-clip-text text-transparent">
              StockGenie
            </h1>
            <p className="text-muted-foreground mt-1">Adobe Stock Metadata &amp; AI Prompt Generator</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="glass glass-interactive rounded-full mr-1"
            >
              {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </Button>
            <div className="glass rounded-full p-1 flex mr-1">
              <Button
                variant={activeMode === "metadata" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveMode("metadata")}
                className={`h-8 px-4 rounded-full transition-all ${activeMode === "metadata" ? "glass shadow-sm" : "bg-transparent hover:bg-white/10"}`}
              >
                Metadata
              </Button>
              <Button
                variant={activeMode === "prompt" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveMode("prompt")}
                className={`h-8 px-4 rounded-full transition-all ${activeMode === "prompt" ? "glass shadow-sm" : "bg-transparent hover:bg-white/10"}`}
              >
                AI Prompt
              </Button>
            </div>
            <Button
              variant="outline"
              className="glass glass-interactive border-transparent"
              onClick={() => keyInputRef.current?.click()}
            >
              <Key className="w-4 h-4 mr-2" />
              {apiKeys.length > 0 ? `${apiKeys.length} Keys Loaded` : "Upload API Keys"}
            </Button>
            <input 
              type="file" 
              ref={keyInputRef} 
              className="hidden" 
              accept=".txt" 
              onChange={handleKeyUpload} 
            />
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
            <Card className="glass glass-panel border-none shadow-none bg-transparent">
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
                    className="w-full glass-interactive bg-primary text-primary-foreground hover:opacity-95 shadow-md"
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
                  
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      className="w-full glass glass-interactive border-transparent"
                      disabled={images.length === 0 || isProcessingAll}
                      onClick={activeMode === "metadata" ? processAll : processAllPrompts}
                    >
                      {isProcessingAll ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Loader2 className="w-4 h-4 mr-2" />
                      )}
                      {activeMode === "metadata" ? "Process All" : "Generate All"}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full glass glass-interactive text-red-500 hover:text-red-600 border-transparent"
                      disabled={images.length === 0 || isProcessingAll}
                      onClick={clearAll}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Clear All
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="glass glass-panel border-none shadow-none bg-transparent">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Download className="w-5 h-5" />
                  Export Options
                </CardTitle>
                <CardDescription>
                  Adobe Stock-ready CSV (Filename, Title, Keywords, Category, Releases)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="adobe-category" className="text-xs uppercase tracking-wider text-muted-foreground">
                    Default Adobe Stock Category (optional)
                  </Label>
                  <select
                    id="adobe-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="glass w-full h-9 px-3 rounded-md text-sm bg-transparent focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">No category</option>
                    {ADOBE_STOCK_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id}. {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                {images.some((img) => img.metadata) && (
                  <Button
                    variant="outline"
                    className="w-full justify-start glass glass-interactive border-transparent"
                    onClick={downloadCSV}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Download Adobe Stock CSV
                  </Button>
                )}
                {images.some((img) => img.prompt) && (
                  <Button
                    variant="outline"
                    className="w-full justify-start glass glass-interactive border-transparent"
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
              <Card className="glass glass-panel border-none shadow-none bg-transparent p-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span>
                      {activeMode === "metadata" ? "Processing Metadata" : "Generating AI Prompts"} 
                      ({processedCount}/{totalToProcess})
                    </span>
                    <span>{Math.round((processedCount / totalToProcess) * 100) || 0}%</span>
                  </div>
                  <Progress value={(processedCount / totalToProcess) * 100} className="h-2" />
                </div>
              </Card>
            )}

            {images.length === 0 ? (
              <div
                className="glass glass-panel glass-interactive h-[400px] border border-dashed border-white/40 dark:border-white/15 rounded-3xl flex flex-col items-center justify-center text-muted-foreground cursor-pointer transition-all hover:scale-[1.01]"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-12 h-12 mb-4 opacity-40" />
                <p className="text-lg font-medium text-foreground">Drag and drop images here</p>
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
                        <Card className="glass glass-panel border-none shadow-none bg-transparent overflow-hidden">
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
