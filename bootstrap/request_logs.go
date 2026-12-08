package bootstrap

import (
	"cmp"
	"context"
	"log/slog"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/web"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

type requestLogKey struct{}

func routeTelemetry(r *web.Request, next web.Next) *web.Response {
	ctx := context.WithValue(r.Context(), requestLogKey{}, r)
	if span := trace.SpanFromContext(ctx); span.IsRecording() {
		span.SetAttributes(attribute.String("url.path", "(unmatched)"), attribute.String("request.id", r.ID()))
		ctx = trace.ContextWithSpan(ctx, routeSpan{Span: span, request: r})
		defer func() { span.SetAttributes(attribute.String("url.path", routePattern(r))) }()
	}
	// The kernel logs the request after all middleware has returned.
	r.Request = r.Request.WithContext(ctx)
	return next(r)
}

func routePattern(r *web.Request) string {
	return cmp.Or(r.Route().URI, "(unmatched)")
}

func withoutRequestPath(r *web.Request, message string) string {
	if path := r.URL.Path; path != "" && path != "/" && strings.Contains(message, path) {
		return strings.ReplaceAll(message, path, routePattern(r))
	}
	return message
}

type routeLogHandler struct{ slog.Handler }

func routeLogs(next slog.Handler, _ *config.Env) (slog.Handler, error) {
	return routeLogHandler{next}, nil
}

func (h routeLogHandler) Handle(ctx context.Context, record slog.Record) error {
	r, ok := ctx.Value(requestLogKey{}).(*web.Request)
	if !ok {
		return h.Handler.Handle(ctx, record)
	}
	safe := slog.NewRecord(record.Time, record.Level, withoutRequestPath(r, record.Message), record.PC)
	record.Attrs(func(a slog.Attr) bool {
		if a.Key == "path" {
			a = slog.String("path", routePattern(r))
		}
		safe.AddAttrs(a)
		return true
	})
	return h.Handler.Handle(ctx, safe)
}

func (h routeLogHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return routeLogHandler{h.Handler.WithAttrs(attrs)}
}

func (h routeLogHandler) WithGroup(name string) slog.Handler {
	return routeLogHandler{h.Handler.WithGroup(name)}
}

// Laravel records the original log on the active span before calling LogHandler.
type routeSpan struct {
	trace.Span
	request *web.Request
}

func (s routeSpan) AddEvent(name string, options ...trace.EventOption) {
	cfg := trace.NewEventConfig(options...)
	attrs := cfg.Attributes()
	for i, a := range attrs {
		if a.Key == "path" {
			attrs[i] = attribute.String("path", routePattern(s.request))
		}
	}
	s.Span.AddEvent(withoutRequestPath(s.request, name), trace.WithTimestamp(cfg.Timestamp()), trace.WithAttributes(attrs...), trace.WithStackTrace(cfg.StackTrace()))
}
