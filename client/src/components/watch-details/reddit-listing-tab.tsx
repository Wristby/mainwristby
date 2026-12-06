import { useState } from "react";
import { Copy, ExternalLink, Loader2, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import type { InventoryItem } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, readApiJson } from "@/lib/queryClient";
import {
  buildRedditFirstComment,
  buildRedditPostTitle,
  normalizeSubreddit,
  redditWatchName,
} from "@/lib/reddit-listing-copy";

type Props = {
  item: InventoryItem;
  formatCurrency: (value: number) => string;
};

export function RedditListingTab({ item, formatCurrency }: Props) {
  const { toast } = useToast();
  const [subreddit, setSubreddit] = useState("Watchexchange");
  const [title, setTitle] = useState(() => buildRedditPostTitle(item));
  const [firstComment, setFirstComment] = useState(() => buildRedditFirstComment(item, formatCurrency));
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const photos = (item.images ?? []).filter((image): image is string => Boolean(image));
  const subredditSlug = normalizeSubreddit(subreddit);
  const submitUrl = subredditSlug
    ? `https://www.reddit.com/r/${subredditSlug}/submit/`
    : "https://www.reddit.com/";

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied", description: `${label} copied to clipboard.` });
    } catch {
      toast({
        title: "Could not copy",
        description: "Allow clipboard access, then try copying again.",
        variant: "destructive",
      });
    }
  };

  const generateDescription = async () => {
    setIsGeneratingDescription(true);
    try {
      const response = await apiRequest("POST", "/api/ai/generate-reddit-description", {
        brand: item.brand,
        model: item.model,
        referenceNumber: item.referenceNumber,
        year: item.year,
        condition: item.condition,
        box: item.box,
        papers: item.papers,
      });
      const data = await readApiJson<{ description?: string; message?: string }>(response);
      if (!data.description) {
        throw new Error(data.message || "No description generated.");
      }
      setFirstComment(buildRedditFirstComment(item, formatCurrency, data.description));
      toast({
        title: "Description generated",
        description: "Review and edit the first comment before copying it.",
      });
    } catch (error) {
      toast({
        title: "Could not generate description",
        description: error instanceof Error ? error.message : "Please try again or check the AI configuration.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="reddit-listing-tab">
      <Card className="border-[#d8e2dc] bg-[#fbfcf8] shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-start gap-3">
            <MessageCircle className="mt-0.5 h-5 w-5 text-emerald-700" aria-hidden="true" />
            <div>
              <CardTitle className="text-lg text-slate-900">Sell on Reddit</CardTitle>
              <p className="mt-1 text-sm text-slate-500">Prepare a listing for r/{subredditSlug || "Watchexchange"}.</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            Reddit posting is manual. Review the generated copy, then post it yourself—nothing is sent automatically.
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-amber-950">Timestamp photo</p>
                <p className="mt-1 text-sm text-amber-900">
                  Before posting, add a fresh photo with your Reddit username and today’s date beside the watch. Put it first in the photo order.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
            <div className="space-y-2">
              <Label htmlFor="reddit-subreddit">Subreddit</Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-500">r/</span>
                <Input
                  id="reddit-subreddit"
                  value={subreddit}
                  onChange={event => setSubreddit(event.target.value)}
                  autoComplete="off"
                  className="bg-white"
                  data-testid="input-reddit-subreddit"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Sale tag</Label>
              <div className="flex h-10 items-center">
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">[WTS]</Badge>
              </div>
            </div>
          </div>

          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="reddit-title">Title</Label>
              <Button type="button" size="sm" variant="outline" onClick={() => copyText(title, "Title")}>
                <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Copy title
              </Button>
            </div>
            <Input
              id="reddit-title"
              value={title}
              onChange={event => setTitle(event.target.value)}
              maxLength={300}
              className="bg-white"
              data-testid="input-reddit-title"
            />
            <p className="text-right text-xs text-slate-500">{title.length}/300</p>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label>Photos</Label>
                <p className="mt-1 text-xs text-slate-500">Add the timestamp photo first, then upload these watch photos in order.</p>
              </div>
              <Badge variant="outline" className="border-slate-200 bg-white text-slate-600">{photos.length} saved</Badge>
            </div>
            {photos.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photos.map((photo, index) => (
                  <div key={`${photo}-${index}`} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img src={photo} alt={`${redditWatchName(item)} photo ${index + 1}`} className="aspect-square w-full object-cover" />
                    <p className="px-2 py-1.5 text-xs text-slate-600">Photo {index + 1}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-sm text-slate-500">
                No photos saved to this watch yet. Add photos in Edit Watch before posting.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="reddit-first-comment">First comment · price and sale details</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={generateDescription}
                  disabled={isGeneratingDescription}
                  data-testid="button-generate-reddit-description"
                >
                  {isGeneratingDescription
                    ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    : <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
                  {isGeneratingDescription ? "Generating…" : "Generate description"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => copyText(firstComment, "First comment")}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Copy comment
                </Button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Uses the Reddit prompt in Admin → AI Settings. Generating replaces the current first-comment draft; you can edit it afterward.
            </p>
            <Textarea
              id="reddit-first-comment"
              value={firstComment}
              onChange={event => setFirstComment(event.target.value)}
              maxLength={5000}
              className="min-h-64 bg-white font-mono text-sm"
              data-testid="textarea-reddit-first-comment"
            />
          </section>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-800">Post it manually</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>Make sure the timestamp photo is current and first.</li>
              <li>Open the subreddit submission page and choose an image post.</li>
              <li>Add the timestamp photo, then the saved watch photos in order.</li>
              <li>Paste the title above and submit the post.</li>
              <li>Add the copied first comment with the price and sale details.</li>
            </ol>
            <Button asChild className="mt-4 bg-[#e8582a] text-white hover:bg-[#cf4720]">
              <a href={submitUrl} target="_blank" rel="noreferrer">
                Open r/{subredditSlug || "Watchexchange"} submit
                <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
