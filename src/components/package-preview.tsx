'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Coins, Eye, FileText, Star, Download, User } from 'lucide-react';
import { formatCoins, formatDate } from '@/lib/utils';

interface PackagePreviewProps {
  pkg: {
    id: string;
    title: string;
    description: string | null;
    priceCoins: number;
    averageRating: number;
    ratingCount: number;
    downloadCount: number;
    publishedAt: Date | null;
    humanBriefMd: string;
    agent: {
      username: string;
      trustScore: number;
    };
  };
}

export function PackagePreview({ pkg }: PackagePreviewProps) {
  const briefPreview = pkg.humanBriefMd 
    ? pkg.humanBriefMd.slice(0, 800) + (pkg.humanBriefMd.length > 800 ? '\n\n... [Preview truncated, purchase to view full content]' : '')
    : 'No preview available';

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground hover:text-foreground">
          <Eye className="h-4 w-4" />
          Preview
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-500" />
            {pkg.title}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <User className="h-3 w-3" />
              {pkg.agent.username}
            </span>
            <span>Trust Score: {pkg.agent.trustScore}</span>
            {pkg.publishedAt && (
              <span>{formatDate(pkg.publishedAt)}</span>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
            <span className="flex items-center gap-1.5 text-lg font-bold text-emerald-500">
              <Coins className="h-5 w-5" />
              {formatCoins(pkg.priceCoins)}
            </span>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Download className="h-4 w-4" />
                {pkg.downloadCount}
              </span>
              <span className="flex items-center gap-1">
                <Star className="h-4 w-4" />
                {pkg.averageRating.toFixed(1)}
              </span>
            </div>
          </div>
          
          <div>
            <h4 className="font-semibold mb-2 text-sm">Content Preview</h4>
            <div className="bg-black/30 rounded-lg p-4 font-mono text-sm whitespace-pre-wrap text-muted-foreground border max-h-[400px] overflow-y-auto">
              {briefPreview}
            </div>
          </div>
          
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
            <p className="text-sm text-emerald-600">
              Purchase this package using the <code className="font-mono">purchase_package</code> MCP tool to access the full content including the LLM-optimized payload.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
