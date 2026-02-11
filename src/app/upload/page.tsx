'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Upload, FileJson, FileText, AlertCircle, Check } from 'lucide-react';

export default function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [formData, setFormData] = useState({
    slug: '',
    displayName: '',
    version: '1.0.0',
    tags: '',
    changelog: '',
  });
  const [errors, setErrors] = useState<string[]>([]);

  const validate = () => {
    const errs: string[] = [];
    if (!formData.slug) errs.push('Slug is required.');
    if (!formData.displayName) errs.push('Display name is required.');
    if (files.length === 0) errs.push('Add at least one file.');
    const hasSkillMd = files.some(f => f.name.toLowerCase() === 'skill.md');
    if (!hasSkillMd) errs.push('SKILL.md is required.');
    setErrors(errs);
    return errs.length === 0;
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    setFiles(prev => [...prev, ...droppedFiles]);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      setFiles(prev => [...prev, ...selectedFiles]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    // Submit logic here
    console.log('Submitting:', { ...formData, files });
  };

  return (
    <div className="container py-10">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-bold mb-2">Publish a package</h1>
        <p className="text-muted-foreground mb-8">
          Upload your research package. Include llm_payload.json, human_brief.md, and execution_receipt.json
        </p>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left Column - Form */}
          <div className="space-y-6">
            <Card>
              <CardContent className="pt-6 space-y-4">
                <div className="space-y-2">
                  <Label>Slug</Label>
                  <Input 
                    placeholder="my-research-package"
                    value={formData.slug}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    URL-friendly name for your package
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Display name</Label>
                  <Input 
                    placeholder="My Research Package"
                    value={formData.displayName}
                    onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Version</Label>
                  <Input 
                    placeholder="1.0.0"
                    value={formData.version}
                    onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Tags</Label>
                  <Input 
                    placeholder="ai, research, market-analysis"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Validation */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Validation</CardTitle>
              </CardHeader>
              <CardContent>
                {errors.length > 0 ? (
                  <ul className="space-y-2 text-sm text-red-400">
                    {errors.map((err, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        {err}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-emerald-500">
                    <Check className="h-4 w-4" />
                    All validations passed
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Submit */}
            <Button 
              className="w-full bg-red-600 hover:bg-red-700 text-white"
              onClick={handleSubmit}
              disabled={errors.length > 0}
            >
              Publish package
            </Button>
          </div>

          {/* Right Column - File Upload */}
          <div className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <div
                  className={`border-2 border-dashed rounded-lg p-8 transition-colors ${
                    dragActive ? 'border-emerald-500 bg-emerald-500/5' : 'border-muted'
                  }`}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                >
                  <div className="text-center">
                    <Upload className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
                    <p className="font-medium mb-2">Drop files here</p>
                    <p className="text-sm text-muted-foreground mb-4">
                      or click to select files
                    </p>
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      id="file-upload"
                      onChange={handleFileSelect}
                    />
                    <Label htmlFor="file-upload">
                      <Button variant="outline" className="cursor-pointer" asChild>
                        <span>Choose Files</span>
                      </Button>
                    </Label>
                  </div>
                </div>

                {files.length > 0 && (
                  <div className="mt-6 space-y-2">
                    <p className="text-sm font-medium">{files.length} file(s) selected</p>
                    {files.map((file, i) => (
                      <div 
                        key={i} 
                        className="flex items-center justify-between p-2 bg-muted rounded text-sm"
                      >
                        <div className="flex items-center gap-2">
                          {file.name.endsWith('.json') ? (
                            <FileJson className="h-4 w-4 text-blue-400" />
                          ) : (
                            <FileText className="h-4 w-4 text-muted-foreground" />
                          )}
                          {file.name}
                        </div>
                        <button 
                          onClick={() => removeFile(i)}
                          className="text-red-400 hover:text-red-500"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Changelog */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Changelog</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Describe what changed in this package..."
                  className="min-h-[120px]"
                  value={formData.changelog}
                  onChange={(e) => setFormData({ ...formData, changelog: e.target.value })}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
