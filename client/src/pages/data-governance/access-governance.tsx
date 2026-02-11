import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Lock,
  Shield,
  Users,
  Plus,
  Search,
  Check,
  X,
  Eye,
  Key,
  FileText,
  Clock,
  Edit,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";

interface DataAccessPolicy {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  policyType: string;
  enforcementLevel: string;
  dataScope: string;
  conditions: any;
  allowedActions: string;
  deniedActions: string;
  status: string;
  appliedTo: string;
  reviewFrequency: string;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface DataAccessRequest {
  id: string;
  tenantId: string;
  requestedBy: string;
  dataAsset: string;
  accessType: string;
  purpose: string;
  justification: string;
  requestedDuration: string;
  status: string;
  approvedBy: string | null;
  expiresAt: string | null;
  requestedAt: string;
  updatedAt: string;
}

const policyFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional().default(""),
  policyType: z.string().min(1, "Policy type is required"),
  enforcementLevel: z.string().min(1, "Enforcement level is required"),
  dataScope: z.string().optional().default(""),
  conditions: z.string().optional().default(""),
  allowedActions: z.string().optional().default(""),
  deniedActions: z.string().optional().default(""),
  status: z.string().min(1, "Status is required"),
  appliedTo: z.string().optional().default(""),
  reviewFrequency: z.string().optional().default(""),
  lastReviewedAt: z.string().optional().default(""),
});
type PolicyFormValues = z.infer<typeof policyFormSchema>;

const requestFormSchema = z.object({
  requestedBy: z.string().min(1, "Requester is required"),
  dataAsset: z.string().min(1, "Data asset is required"),
  accessType: z.string().min(1, "Access type is required"),
  purpose: z.string().min(1, "Purpose is required"),
  justification: z.string().optional().default(""),
  requestedDuration: z.string().optional().default(""),
});
type RequestFormValues = z.infer<typeof requestFormSchema>;

const policyTypes = [
  { value: "role_based", label: "Role Based" },
  { value: "attribute_based", label: "Attribute Based" },
  { value: "purpose_based", label: "Purpose Based" },
  { value: "time_based", label: "Time Based" },
  { value: "location_based", label: "Location Based" },
];

const enforcementLevels = [
  { value: "enforce", label: "Enforce" },
  { value: "monitor", label: "Monitor" },
  { value: "audit_only", label: "Audit Only" },
];

const policyStatuses = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "draft", label: "Draft" },
];

const accessTypes = [
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin" },
  { value: "export", label: "Export" },
  { value: "delete", label: "Delete" },
];

const requestStatuses = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "denied", label: "Denied" },
  { value: "expired", label: "Expired" },
  { value: "revoked", label: "Revoked" },
];

function getStatusBadgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "active":
    case "approved":
      return "default";
    case "inactive":
    case "denied":
    case "revoked":
      return "destructive";
    case "pending":
    case "draft":
      return "secondary";
    case "expired":
      return "outline";
    default:
      return "secondary";
  }
}

function getPolicyTypeLabel(value: string): string {
  return policyTypes.find((t) => t.value === value)?.label || value;
}

function getEnforcementLabel(value: string): string {
  return enforcementLevels.find((e) => e.value === value)?.label || value;
}

function getAccessTypeLabel(value: string): string {
  return accessTypes.find((a) => a.value === value)?.label || value;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString();
}

export default function DataAccessGovernancePage() {
  const { currentTenantId } = useTenant();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("policies");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPolicyType, setFilterPolicyType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  const [isPolicyDialogOpen, setIsPolicyDialogOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<DataAccessPolicy | null>(null);
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);

  const { data: policies = [], isLoading: policiesLoading } = useQuery<DataAccessPolicy[]>({
    queryKey: ["/api/data-access-policies", currentTenantId],
  });

  const { data: requests = [], isLoading: requestsLoading } = useQuery<DataAccessRequest[]>({
    queryKey: ["/api/data-access-requests", currentTenantId],
  });

  const createPolicyMutation = useMutation({
    mutationFn: async (data: PolicyFormValues) => {
      let parsedConditions = null;
      if (data.conditions) {
        try {
          parsedConditions = JSON.parse(data.conditions);
        } catch {
          parsedConditions = null;
        }
      }
      return apiRequest("POST", "/api/data-access-policies", {
        ...data,
        conditions: parsedConditions,
        lastReviewedAt: data.lastReviewedAt || null,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-access-policies"] });
      setIsPolicyDialogOpen(false);
      setEditingPolicy(null);
      policyForm.reset();
      toast({ title: "Policy created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create policy", description: error.message, variant: "destructive" });
    },
  });

  const updatePolicyMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: PolicyFormValues }) => {
      let parsedConditions = null;
      if (data.conditions) {
        try {
          parsedConditions = JSON.parse(data.conditions);
        } catch {
          parsedConditions = null;
        }
      }
      return apiRequest("PATCH", `/api/data-access-policies/${id}`, {
        ...data,
        conditions: parsedConditions,
        lastReviewedAt: data.lastReviewedAt || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-access-policies"] });
      setIsPolicyDialogOpen(false);
      setEditingPolicy(null);
      policyForm.reset();
      toast({ title: "Policy updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to update policy", description: error.message, variant: "destructive" });
    },
  });

  const createRequestMutation = useMutation({
    mutationFn: async (data: RequestFormValues) => {
      return apiRequest("POST", "/api/data-access-requests", {
        ...data,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-access-requests"] });
      setIsRequestDialogOpen(false);
      requestForm.reset();
      toast({ title: "Access request submitted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to submit request", description: error.message, variant: "destructive" });
    },
  });

  const approveRequestMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/data-access-requests/${id}`, {
        status: "approved",
        approvedBy: "Current User",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-access-requests"] });
      toast({ title: "Request approved" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to approve request", description: error.message, variant: "destructive" });
    },
  });

  const denyRequestMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/data-access-requests/${id}`, {
        status: "denied",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-access-requests"] });
      toast({ title: "Request denied" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to deny request", description: error.message, variant: "destructive" });
    },
  });

  const policyForm = useForm<PolicyFormValues>({
    resolver: zodResolver(policyFormSchema),
    defaultValues: {
      name: "",
      description: "",
      policyType: "",
      enforcementLevel: "",
      dataScope: "",
      conditions: "",
      allowedActions: "",
      deniedActions: "",
      status: "draft",
      appliedTo: "",
      reviewFrequency: "",
      lastReviewedAt: "",
    },
  });

  const requestForm = useForm<RequestFormValues>({
    resolver: zodResolver(requestFormSchema),
    defaultValues: {
      requestedBy: "",
      dataAsset: "",
      accessType: "",
      purpose: "",
      justification: "",
      requestedDuration: "",
    },
  });

  const filteredPolicies = useMemo(() => {
    return policies.filter((p) => {
      const matchesSearch =
        !searchQuery ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterPolicyType === "all" || p.policyType === filterPolicyType;
      const matchesStatus = filterStatus === "all" || p.status === filterStatus;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [policies, searchQuery, filterPolicyType, filterStatus]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const matchesSearch =
        !searchQuery ||
        r.requestedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.dataAsset.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = filterStatus === "all" || r.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [requests, searchQuery, filterStatus]);

  const totalPolicies = policies.length;
  const activePolicies = policies.filter((p) => p.status === "active").length;
  const pendingRequests = requests.filter((r) => r.status === "pending").length;
  const violations = policies.filter((p) => p.enforcementLevel === "enforce" && p.status === "active").length;

  const openCreatePolicy = () => {
    setEditingPolicy(null);
    policyForm.reset({
      name: "",
      description: "",
      policyType: "",
      enforcementLevel: "",
      dataScope: "",
      conditions: "",
      allowedActions: "",
      deniedActions: "",
      status: "draft",
      appliedTo: "",
      reviewFrequency: "",
      lastReviewedAt: "",
    });
    setIsPolicyDialogOpen(true);
  };

  const openEditPolicy = (policy: DataAccessPolicy) => {
    setEditingPolicy(policy);
    policyForm.reset({
      name: policy.name,
      description: policy.description || "",
      policyType: policy.policyType,
      enforcementLevel: policy.enforcementLevel,
      dataScope: policy.dataScope || "",
      conditions: policy.conditions ? JSON.stringify(policy.conditions, null, 2) : "",
      allowedActions: policy.allowedActions || "",
      deniedActions: policy.deniedActions || "",
      status: policy.status,
      appliedTo: policy.appliedTo || "",
      reviewFrequency: policy.reviewFrequency || "",
      lastReviewedAt: policy.lastReviewedAt ? policy.lastReviewedAt.split("T")[0] : "",
    });
    setIsPolicyDialogOpen(true);
  };

  const onPolicySubmit = (data: PolicyFormValues) => {
    if (editingPolicy) {
      updatePolicyMutation.mutate({ id: editingPolicy.id, data });
    } else {
      createPolicyMutation.mutate(data);
    }
  };

  const onRequestSubmit = (data: RequestFormValues) => {
    createRequestMutation.mutate(data);
  };

  const isLoading = policiesLoading || requestsLoading;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" data-testid="loading-access-governance">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="page-access-governance">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">Data Access Governance</h1>
          <p className="text-sm text-muted-foreground">
            Manage access policies, review requests, and enforce data governance controls
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Access Policies</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="value-total-policies">{totalPolicies}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-active-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Policies</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="value-active-policies">{activePolicies}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-pending-requests">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Access Requests</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="value-pending-requests">{pendingRequests}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-violations">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Violations Detected</CardTitle>
            <Lock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="value-violations">{violations}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={filterPolicyType} onValueChange={setFilterPolicyType}>
          <SelectTrigger className="w-[180px]" data-testid="select-filter-policy-type">
            <SelectValue placeholder="Policy Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {policyTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[160px]" data-testid="select-filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {(activeTab === "policies" ? policyStatuses : requestStatuses).map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} data-testid="tabs-access-governance">
        <TabsList>
          <TabsTrigger value="policies" data-testid="tab-policies">
            <Shield className="h-4 w-4 mr-1" />
            Policies
          </TabsTrigger>
          <TabsTrigger value="requests" data-testid="tab-requests">
            <Key className="h-4 w-4 mr-1" />
            Access Requests
          </TabsTrigger>
        </TabsList>

        <TabsContent value="policies" className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h2 className="text-lg font-semibold">Access Policies</h2>
            <Button onClick={openCreatePolicy} data-testid="button-create-policy">
              <Plus className="h-4 w-4 mr-1" />
              Create Policy
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table data-testid="table-policies">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Policy Type</TableHead>
                    <TableHead>Enforcement</TableHead>
                    <TableHead>Data Scope</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Applied To</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPolicies.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                        No access policies found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPolicies.map((policy) => (
                      <TableRow key={policy.id} data-testid={`row-policy-${policy.id}`}>
                        <TableCell className="font-medium" data-testid={`text-policy-name-${policy.id}`}>
                          {policy.name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" data-testid={`badge-policy-type-${policy.id}`}>
                            {getPolicyTypeLabel(policy.policyType)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" data-testid={`badge-enforcement-${policy.id}`}>
                            {getEnforcementLabel(policy.enforcementLevel)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[150px] truncate" data-testid={`text-data-scope-${policy.id}`}>
                          {policy.dataScope || "-"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(policy.status)} data-testid={`badge-policy-status-${policy.id}`}>
                            {policy.status}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-applied-to-${policy.id}`}>
                          {policy.appliedTo || "-"}
                        </TableCell>
                        <TableCell data-testid={`text-policy-created-${policy.id}`}>
                          {formatDate(policy.createdAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditPolicy(policy)}
                              data-testid={`button-edit-policy-${policy.id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditPolicy(policy)}
                              data-testid={`button-view-policy-${policy.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="requests" className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h2 className="text-lg font-semibold">Access Requests</h2>
            <Button onClick={() => setIsRequestDialogOpen(true)} data-testid="button-create-request">
              <Plus className="h-4 w-4 mr-1" />
              New Request
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table data-testid="table-requests">
                <TableHeader>
                  <TableRow>
                    <TableHead>Requester</TableHead>
                    <TableHead>Data Asset</TableHead>
                    <TableHead>Access Type</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested At</TableHead>
                    <TableHead>Approved By</TableHead>
                    <TableHead>Expires At</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRequests.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                        No access requests found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRequests.map((request) => (
                      <TableRow key={request.id} data-testid={`row-request-${request.id}`}>
                        <TableCell className="font-medium" data-testid={`text-requester-${request.id}`}>
                          <div className="flex items-center gap-1">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            {request.requestedBy}
                          </div>
                        </TableCell>
                        <TableCell data-testid={`text-data-asset-${request.id}`}>
                          {request.dataAsset}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" data-testid={`badge-access-type-${request.id}`}>
                            {getAccessTypeLabel(request.accessType)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[150px] truncate" data-testid={`text-purpose-${request.id}`}>
                          {request.purpose}
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(request.status)} data-testid={`badge-request-status-${request.id}`}>
                            {request.status}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-requested-at-${request.id}`}>
                          {formatDate(request.requestedAt)}
                        </TableCell>
                        <TableCell data-testid={`text-approved-by-${request.id}`}>
                          {request.approvedBy || "-"}
                        </TableCell>
                        <TableCell data-testid={`text-expires-at-${request.id}`}>
                          {formatDate(request.expiresAt)}
                        </TableCell>
                        <TableCell>
                          {request.status === "pending" ? (
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => approveRequestMutation.mutate(request.id)}
                                disabled={approveRequestMutation.isPending}
                                data-testid={`button-approve-request-${request.id}`}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => denyRequestMutation.mutate(request.id)}
                                disabled={denyRequestMutation.isPending}
                                data-testid={`button-deny-request-${request.id}`}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="icon"
                              variant="ghost"
                              data-testid={`button-view-request-${request.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isPolicyDialogOpen} onOpenChange={setIsPolicyDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-policy">
          <DialogHeader>
            <DialogTitle data-testid="text-policy-dialog-title">
              {editingPolicy ? "Edit Access Policy" : "Create Access Policy"}
            </DialogTitle>
            <DialogDescription>
              {editingPolicy ? "Update the access policy details below." : "Define a new data access policy with conditions and enforcement rules."}
            </DialogDescription>
          </DialogHeader>
          <Form {...policyForm}>
            <form onSubmit={policyForm.handleSubmit(onPolicySubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={policyForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Policy name" data-testid="input-policy-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="policyType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Policy Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-policy-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {policyTypes.map((t) => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="enforcementLevel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Enforcement Level</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-enforcement-level">
                            <SelectValue placeholder="Select level" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {enforcementLevels.map((e) => (
                            <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-policy-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {policyStatuses.map((s) => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={policyForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Policy description" data-testid="input-policy-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={policyForm.control}
                name="dataScope"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Scope</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Define the data scope for this policy" data-testid="input-data-scope" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={policyForm.control}
                name="conditions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conditions (JSON)</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder='{"condition": "value"}' className="font-mono text-sm" data-testid="input-conditions" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={policyForm.control}
                  name="allowedActions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Allowed Actions</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="read, write" data-testid="input-allowed-actions" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="deniedActions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Denied Actions</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="delete, export" data-testid="input-denied-actions" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="appliedTo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Applied To</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., All departments" data-testid="input-applied-to" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="reviewFrequency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Review Frequency</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., Quarterly" data-testid="input-review-frequency" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={policyForm.control}
                  name="lastReviewedAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Last Reviewed At</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" data-testid="input-last-reviewed-at" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsPolicyDialogOpen(false)} data-testid="button-cancel-policy">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createPolicyMutation.isPending || updatePolicyMutation.isPending}
                  data-testid="button-submit-policy"
                >
                  {(createPolicyMutation.isPending || updatePolicyMutation.isPending) ? "Saving..." : editingPolicy ? "Update Policy" : "Create Policy"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
        <DialogContent className="max-w-lg" data-testid="dialog-request">
          <DialogHeader>
            <DialogTitle data-testid="text-request-dialog-title">New Access Request</DialogTitle>
            <DialogDescription>
              Submit a new data access request for review and approval.
            </DialogDescription>
          </DialogHeader>
          <Form {...requestForm}>
            <form onSubmit={requestForm.handleSubmit(onRequestSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={requestForm.control}
                  name="requestedBy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Requested By</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Requester name" data-testid="input-requested-by" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={requestForm.control}
                  name="dataAsset"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Asset</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Data asset name" data-testid="input-data-asset" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={requestForm.control}
                name="accessType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Access Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-access-type">
                          <SelectValue placeholder="Select access type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {accessTypes.map((a) => (
                          <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={requestForm.control}
                name="purpose"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Purpose</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Describe the purpose of access" data-testid="input-purpose" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={requestForm.control}
                name="justification"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Justification</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Business justification for the request" data-testid="input-justification" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={requestForm.control}
                name="requestedDuration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Requested Duration</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., 30 days, 6 months" data-testid="input-requested-duration" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsRequestDialogOpen(false)} data-testid="button-cancel-request">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createRequestMutation.isPending}
                  data-testid="button-submit-request"
                >
                  {createRequestMutation.isPending ? "Submitting..." : "Submit Request"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
