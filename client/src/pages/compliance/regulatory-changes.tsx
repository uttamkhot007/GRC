import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Scale,
  AlertTriangle,
  Plus,
  Search,
  Calendar,
  Globe,
  FileText,
  Shield,
  Clock,
  Edit,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { RegulatoryChange } from "@shared/schema";

const changeTypes = [
  { value: "new_regulation", label: "New Regulation" },
  { value: "amendment", label: "Amendment" },
  { value: "enforcement_action", label: "Enforcement Action" },
  { value: "guidance", label: "Guidance" },
  { value: "repeal", label: "Repeal" },
];

const impactLevels = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const statuses = [
  { value: "identified", label: "Identified" },
  { value: "under_review", label: "Under Review" },
  { value: "impact_assessed", label: "Impact Assessed" },
  { value: "action_required", label: "Action Required" },
  { value: "implemented", label: "Implemented" },
  { value: "no_action", label: "No Action" },
];

const impactColors: Record<string, string> = {
  critical: "bg-destructive text-white",
  high: "bg-chart-3 text-white",
  medium: "bg-chart-1 text-white",
  low: "bg-chart-2 text-white",
};

const statusColors: Record<string, string> = {
  identified: "bg-muted text-muted-foreground",
  under_review: "bg-chart-1/20 text-chart-1",
  impact_assessed: "bg-primary/20 text-primary",
  action_required: "bg-destructive/20 text-destructive",
  implemented: "bg-chart-2/20 text-chart-2",
  no_action: "bg-muted text-muted-foreground",
};

const regulatoryChangeFormSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().optional(),
  regulatoryBody: z.string().optional(),
  jurisdiction: z.string().optional(),
  changeType: z.string().min(1, "Change type is required"),
  impactLevel: z.string().min(1, "Impact level is required"),
  status: z.string().min(1, "Status is required"),
  effectiveDate: z.string().optional(),
  complianceDeadline: z.string().optional(),
  impactAnalysis: z.string().optional(),
  requiredActions: z.string().optional(),
  affectedFrameworks: z.string().optional(),
  affectedControls: z.string().optional(),
  sourceUrl: z.string().optional(),
  assignedTo: z.string().optional(),
});

type FormValues = z.infer<typeof regulatoryChangeFormSchema>;

function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = new Date(date);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function isThisQuarter(date: string | Date | null | undefined): boolean {
  if (!date) return false;
  const d = new Date(date);
  const now = new Date();
  const qStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
  const qEnd = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 + 3, 0);
  return d >= qStart && d <= qEnd;
}

function AffectedAreas({ frameworks, controls }: { frameworks: unknown; controls: unknown }) {
  const fwList: string[] = Array.isArray(frameworks) ? frameworks.map(String) : [];
  const ctrlList: string[] = Array.isArray(controls) ? controls.map(String) : [];
  if (fwList.length === 0 && ctrlList.length === 0) return null;
  return (
    <div>
      <h4 className="text-sm font-semibold mb-3">Affected Areas</h4>
      <div className="flex flex-wrap gap-2">
        {fwList.map((fw, i) => (
          <Badge key={`fw-${i}`} variant="outline" data-testid={`badge-framework-${i}`}>
            <Shield className="h-3 w-3 mr-1" /> {fw}
          </Badge>
        ))}
        {ctrlList.map((ctrl, i) => (
          <Badge key={`ctrl-${i}`} variant="outline" data-testid={`badge-control-${i}`}>
            <FileText className="h-3 w-3 mr-1" /> {ctrl}
          </Badge>
        ))}
      </div>
    </div>
  );
}

export default function RegulatoryChangesPage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [impactFilter, setImpactFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingChange, setEditingChange] = useState<RegulatoryChange | null>(null);
  const [selectedChange, setSelectedChange] = useState<RegulatoryChange | null>(null);

  const { data: changes = [], isLoading } = useQuery<RegulatoryChange[]>({
    queryKey: ["/api/regulatory-changes", currentTenantId],
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(regulatoryChangeFormSchema),
    defaultValues: {
      title: "",
      description: "",
      regulatoryBody: "",
      jurisdiction: "",
      changeType: "amendment",
      impactLevel: "medium",
      status: "identified",
      effectiveDate: "",
      complianceDeadline: "",
      impactAnalysis: "",
      requiredActions: "",
      affectedFrameworks: "",
      affectedControls: "",
      sourceUrl: "",
      assignedTo: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      const payload: any = {
        title: data.title,
        description: data.description || null,
        regulatoryBody: data.regulatoryBody || null,
        jurisdiction: data.jurisdiction || null,
        changeType: data.changeType,
        impactLevel: data.impactLevel,
        status: data.status,
        effectiveDate: data.effectiveDate ? new Date(data.effectiveDate).toISOString() : null,
        publishedDate: data.complianceDeadline ? new Date(data.complianceDeadline).toISOString() : null,
        impactAnalysis: data.impactAnalysis || null,
        actionItems: data.requiredActions ? { actions: data.requiredActions } : null,
        affectedFrameworks: data.affectedFrameworks ? data.affectedFrameworks.split(",").map(s => s.trim()).filter(Boolean) : null,
        affectedControls: data.affectedControls ? data.affectedControls.split(",").map(s => s.trim()).filter(Boolean) : null,
        sourceUrl: data.sourceUrl || null,
        assignedTo: data.assignedTo || null,
        tenantId: currentTenantId,
      };
      if (editingChange) {
        return apiRequest("PATCH", `/api/regulatory-changes/${editingChange.id}`, payload);
      }
      return apiRequest("POST", "/api/regulatory-changes", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/regulatory-changes"] });
      setIsDialogOpen(false);
      setEditingChange(null);
      form.reset();
      toast({ title: editingChange ? "Change updated successfully" : "Change created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to save change", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/regulatory-changes/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/regulatory-changes"] });
      toast({ title: "Change deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete change", description: error.message, variant: "destructive" });
    },
  });

  const openCreate = () => {
    setEditingChange(null);
    form.reset({
      title: "",
      description: "",
      regulatoryBody: "",
      jurisdiction: "",
      changeType: "amendment",
      impactLevel: "medium",
      status: "identified",
      effectiveDate: "",
      complianceDeadline: "",
      impactAnalysis: "",
      requiredActions: "",
      affectedFrameworks: "",
      affectedControls: "",
      sourceUrl: "",
      assignedTo: "",
    });
    setIsDialogOpen(true);
  };

  const openEdit = (change: RegulatoryChange) => {
    setEditingChange(change);
    const fws = change.affectedFrameworks;
    const ctrls = change.affectedControls;
    form.reset({
      title: change.title,
      description: change.description || "",
      regulatoryBody: change.regulatoryBody || "",
      jurisdiction: change.jurisdiction || "",
      changeType: change.changeType || "amendment",
      impactLevel: change.impactLevel || "medium",
      status: change.status || "identified",
      effectiveDate: change.effectiveDate ? new Date(change.effectiveDate).toISOString().split("T")[0] : "",
      complianceDeadline: change.publishedDate ? new Date(change.publishedDate).toISOString().split("T")[0] : "",
      impactAnalysis: change.impactAnalysis || "",
      requiredActions: typeof change.actionItems === "object" && change.actionItems && "actions" in (change.actionItems as any) ? (change.actionItems as any).actions : "",
      affectedFrameworks: Array.isArray(fws) ? (fws as string[]).join(", ") : "",
      affectedControls: Array.isArray(ctrls) ? (ctrls as string[]).join(", ") : "",
      sourceUrl: change.sourceUrl || "",
      assignedTo: change.assignedTo || "",
    });
    setIsDialogOpen(true);
  };

  const stats = useMemo(() => {
    const total = changes.length;
    const pendingAssessment = changes.filter(c => c.status === "identified" || c.status === "under_review").length;
    const highImpact = changes.filter(c => c.impactLevel === "critical" || c.impactLevel === "high").length;
    const thisQuarter = changes.filter(c => isThisQuarter(c.createdAt)).length;
    return { total, pendingAssessment, highImpact, thisQuarter };
  }, [changes]);

  const filteredChanges = useMemo(() => {
    return changes.filter(c => {
      const matchesSearch = !searchQuery ||
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.regulatoryBody?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.jurisdiction?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || c.status === statusFilter;
      const matchesImpact = impactFilter === "all" || c.impactLevel === impactFilter;
      return matchesSearch && matchesStatus && matchesImpact;
    });
  }, [changes, searchQuery, statusFilter, impactFilter]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="regulatory-changes-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-page-title">
            <Scale className="h-6 w-6 text-primary" />
            Regulatory Change Management
          </h1>
          <p className="text-muted-foreground">Track, assess, and respond to regulatory changes</p>
        </div>
        <Button onClick={openCreate} data-testid="button-create-change">
          <Plus className="h-4 w-4 mr-2" /> New Change
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-changes">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-changes">{stats.total}</p>
                <p className="text-xs text-muted-foreground">Total Regulatory Changes</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-pending-assessments">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-1/10">
                <Clock className="h-5 w-5 text-chart-1" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-pending-assessments">{stats.pendingAssessment}</p>
                <p className="text-xs text-muted-foreground">Pending Impact Assessments</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-high-impact">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-high-impact">{stats.highImpact}</p>
                <p className="text-xs text-muted-foreground">High Impact Changes</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-this-quarter">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-2/10">
                <Calendar className="h-5 w-5 text-chart-2" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-this-quarter">{stats.thisQuarter}</p>
                <p className="text-xs text-muted-foreground">Changes This Quarter</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search changes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search-changes"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48" data-testid="select-filter-status">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {statuses.map(s => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={impactFilter} onValueChange={setImpactFilter}>
          <SelectTrigger className="w-48" data-testid="select-filter-impact">
            <SelectValue placeholder="All Impact Levels" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Impact Levels</SelectItem>
            {impactLevels.map(l => (
              <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="table" className="space-y-4">
        <TabsList data-testid="tabs-view">
          <TabsTrigger value="table" data-testid="tab-table">Table View</TabsTrigger>
          <TabsTrigger value="timeline" data-testid="tab-timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="table">
          {filteredChanges.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Scale className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2" data-testid="text-empty-title">No Regulatory Changes Found</h3>
                <p className="text-muted-foreground mb-4">
                  {searchQuery || statusFilter !== "all" || impactFilter !== "all"
                    ? "No changes match your filters"
                    : "Create your first regulatory change to get started"}
                </p>
                <Button onClick={openCreate} data-testid="button-create-first-change">
                  <Plus className="h-4 w-4 mr-2" /> New Change
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <Table data-testid="table-changes">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Title</TableHead>
                      <TableHead>Regulation</TableHead>
                      <TableHead>Jurisdiction</TableHead>
                      <TableHead>Change Type</TableHead>
                      <TableHead>Impact Level</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Effective Date</TableHead>
                      <TableHead>Compliance Deadline</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredChanges.map((change) => (
                      <TableRow
                        key={change.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedChange(change)}
                        data-testid={`row-change-${change.id}`}
                      >
                        <TableCell className="font-medium max-w-[200px] truncate" data-testid={`text-title-${change.id}`}>
                          {change.title}
                        </TableCell>
                        <TableCell data-testid={`text-regulation-${change.id}`}>
                          {change.regulatoryBody || "—"}
                        </TableCell>
                        <TableCell data-testid={`text-jurisdiction-${change.id}`}>
                          <span className="flex items-center gap-1">
                            <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                            {change.jurisdiction || "—"}
                          </span>
                        </TableCell>
                        <TableCell data-testid={`text-type-${change.id}`}>
                          <Badge variant="outline" className="capitalize">
                            {(change.changeType || "amendment").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`badge-impact-${change.id}`}>
                          <Badge className={`${impactColors[change.impactLevel || "medium"]} border-0 capitalize`}>
                            {change.impactLevel || "medium"}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`badge-status-${change.id}`}>
                          <Badge className={`${statusColors[change.status || "identified"]} border-0 capitalize`}>
                            {(change.status || "identified").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-effective-${change.id}`}>
                          {formatDate(change.effectiveDate)}
                        </TableCell>
                        <TableCell data-testid={`text-deadline-${change.id}`}>
                          {formatDate(change.publishedDate)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={(e) => { e.stopPropagation(); openEdit(change); }}
                              data-testid={`button-edit-${change.id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(change.id); }}
                              data-testid={`button-delete-${change.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="timeline">
          <div className="space-y-4" data-testid="timeline-view">
            {filteredChanges
              .filter(c => c.effectiveDate || c.publishedDate)
              .sort((a, b) => {
                const dateA = new Date(a.effectiveDate || a.createdAt || 0).getTime();
                const dateB = new Date(b.effectiveDate || b.createdAt || 0).getTime();
                return dateB - dateA;
              })
              .map((change) => (
                <Card key={change.id} className="hover-elevate cursor-pointer" onClick={() => setSelectedChange(change)} data-testid={`timeline-card-${change.id}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4">
                      <div className="flex flex-col items-center">
                        <div className={`w-3 h-3 rounded-full ${change.impactLevel === "critical" || change.impactLevel === "high" ? "bg-destructive" : "bg-primary"}`} />
                        <div className="w-0.5 h-full bg-border mt-1 min-h-[40px]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                          <h3 className="font-semibold truncate">{change.title}</h3>
                          <div className="flex items-center gap-2">
                            <Badge className={`${impactColors[change.impactLevel || "medium"]} border-0 capitalize`}>
                              {change.impactLevel || "medium"}
                            </Badge>
                            <Badge className={`${statusColors[change.status || "identified"]} border-0 capitalize`}>
                              {(change.status || "identified").replace(/_/g, " ")}
                            </Badge>
                          </div>
                        </div>
                        {change.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{change.description}</p>
                        )}
                        <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
                          {change.effectiveDate && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> Effective: {formatDate(change.effectiveDate)}
                            </span>
                          )}
                          {change.publishedDate && (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" /> Deadline: {formatDate(change.publishedDate)}
                            </span>
                          )}
                          {change.jurisdiction && (
                            <span className="flex items-center gap-1">
                              <Globe className="h-3 w-3" /> {change.jurisdiction}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            {filteredChanges.filter(c => c.effectiveDate || c.publishedDate).length === 0 && (
              <Card>
                <CardContent className="p-12 text-center">
                  <Calendar className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Timeline Data</h3>
                  <p className="text-muted-foreground">Add effective dates or compliance deadlines to see the timeline</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!selectedChange} onOpenChange={(open) => { if (!open) setSelectedChange(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedChange && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Scale className="h-5 w-5 text-primary" />
                  {selectedChange.title}
                </DialogTitle>
                <DialogDescription>{selectedChange.description || "No description provided"}</DialogDescription>
              </DialogHeader>
              <div className="space-y-6">
                <div data-testid="detail-impact-section">
                  <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4" /> Impact Assessment
                  </h4>
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`px-4 py-2 rounded-lg ${impactColors[selectedChange.impactLevel || "medium"]} font-semibold capitalize`} data-testid="detail-impact-badge">
                      {selectedChange.impactLevel || "medium"} Impact
                    </div>
                    <Badge className={`${statusColors[selectedChange.status || "identified"]} border-0 capitalize`}>
                      {(selectedChange.status || "identified").replace(/_/g, " ")}
                    </Badge>
                  </div>
                  {selectedChange.impactAnalysis && (
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm" data-testid="detail-impact-analysis">{selectedChange.impactAnalysis}</p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Regulation</p>
                    <p className="text-sm font-medium" data-testid="detail-regulation">{selectedChange.regulatoryBody || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Jurisdiction</p>
                    <p className="text-sm font-medium flex items-center gap-1" data-testid="detail-jurisdiction">
                      <Globe className="h-3.5 w-3.5" /> {selectedChange.jurisdiction || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Change Type</p>
                    <p className="text-sm font-medium capitalize" data-testid="detail-type">
                      {(selectedChange.changeType || "amendment").replace(/_/g, " ")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Source URL</p>
                    {selectedChange.sourceUrl ? (
                      <a href={selectedChange.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline" data-testid="detail-source-url">
                        View Source
                      </a>
                    ) : (
                      <p className="text-sm text-muted-foreground">—</p>
                    )}
                  </div>
                </div>

                <div data-testid="detail-timeline-section">
                  <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Key Dates
                  </h4>
                  <div className="flex items-stretch gap-4">
                    <div className="flex-1 p-3 rounded-lg bg-muted/50 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Effective Date</p>
                      <p className="text-sm font-semibold" data-testid="detail-effective-date">
                        {formatDate(selectedChange.effectiveDate)}
                      </p>
                    </div>
                    <div className="flex items-center">
                      <div className="w-8 h-0.5 bg-border" />
                    </div>
                    <div className="flex-1 p-3 rounded-lg bg-muted/50 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Compliance Deadline</p>
                      <p className="text-sm font-semibold" data-testid="detail-deadline">
                        {formatDate(selectedChange.publishedDate)}
                      </p>
                    </div>
                  </div>
                </div>

                <AffectedAreas frameworks={selectedChange.affectedFrameworks} controls={selectedChange.affectedControls} />
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => { setSelectedChange(null); openEdit(selectedChange); }} data-testid="button-detail-edit">
                  <Edit className="h-4 w-4 mr-2" /> Edit
                </Button>
                <Button variant="destructive" onClick={() => { deleteMutation.mutate(selectedChange.id); setSelectedChange(null); }} data-testid="button-detail-delete">
                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) { setIsDialogOpen(false); setEditingChange(null); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="dialog-title">
              {editingChange ? "Edit Regulatory Change" : "Create Regulatory Change"}
            </DialogTitle>
            <DialogDescription>
              {editingChange ? "Update the regulatory change details" : "Track a new regulatory change and assess its impact"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., GDPR Article 25 Amendment" {...field} data-testid="input-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe the regulatory change..." {...field} data-testid="input-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="regulatoryBody"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Regulation</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., GDPR, SOX, HIPAA" {...field} data-testid="input-regulation" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="jurisdiction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Jurisdiction</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., EU, United States, Global" {...field} data-testid="input-jurisdiction" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="changeType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Change Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-change-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {changeTypes.map(t => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="impactLevel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Impact Level</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-impact-level">
                            <SelectValue placeholder="Select level" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {impactLevels.map(l => (
                            <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {statuses.map(s => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="effectiveDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Effective Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-effective-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="complianceDeadline"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Compliance Deadline</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-compliance-deadline" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="impactAnalysis"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Impact Assessment</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe the impact of this regulatory change..." {...field} data-testid="input-impact-assessment" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="requiredActions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Required Actions</FormLabel>
                    <FormControl>
                      <Textarea placeholder="List required actions to achieve compliance..." {...field} data-testid="input-required-actions" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="affectedFrameworks"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Affected Frameworks</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., ISO 27001, SOC 2" {...field} data-testid="input-affected-frameworks" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="affectedControls"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Affected Controls</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., AC-1, AC-2" {...field} data-testid="input-affected-controls" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="sourceUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Source URL</FormLabel>
                      <FormControl>
                        <Input placeholder="https://..." {...field} data-testid="input-source-url" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="assignedTo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assigned To</FormLabel>
                      <FormControl>
                        <Input placeholder="User ID or name" {...field} data-testid="input-assigned-to" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { setIsDialogOpen(false); setEditingChange(null); }} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit">
                  {createMutation.isPending ? "Saving..." : editingChange ? "Update Change" : "Create Change"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
