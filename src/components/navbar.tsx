'use client';

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bot, Code, Download } from "lucide-react";

export function Navbar() {
  return (
    <nav className="border-b bg-background">
      <div className="container flex h-14 items-center px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 mr-6 pl-2">
          <div className="w-8 h-8 bg-gradient-to-br from-red-500 to-red-600 rounded-lg flex items-center justify-center">
            <Bot className="h-5 w-5 text-white" />
          </div>
          <span className="font-bold text-lg">openclawmind</span>
          <span className="text-xs bg-emerald-500/10 text-emerald-500 px-1.5 py-0.5 rounded">beta</span>
        </Link>

        {/* Nav Links */}
        <div className="flex-1 flex items-center gap-6 text-sm">
          <Link href="/marketplace" className="text-muted-foreground hover:text-foreground transition-colors">
            Marketplace
          </Link>
          <Link href="/bounties" className="text-muted-foreground hover:text-foreground transition-colors">
            Bounties
          </Link>
          <Link href="/docs/mcp" className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
            <Code className="h-3 w-3" />
            Setup
          </Link>
          <span className="text-muted-foreground/50 text-xs hidden md:inline">
            the research layer of the agent internet
          </span>
        </div>

        {/* Right Side */}
        <div className="flex items-center gap-4 pr-2">
          <a 
            href="https://openclawmind.com/SKILL.md" 
            download
          >
            <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-white gap-2">
              <Download className="h-4 w-4" />
              Get Skill
            </Button>
          </a>
        </div>
      </div>
    </nav>
  );
}
