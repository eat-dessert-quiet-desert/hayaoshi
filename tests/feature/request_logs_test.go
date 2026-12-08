package feature_test

import (
	"bytes"
	"encoding/json/v2"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"testing"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/laraveltest"
	"go.laravel.com/routing"
	"go.laravel.com/web"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"

	"app/tests"
)

func TestOnlyRoutePatternsReachLogsAndTraces(t *testing.T) {
	for _, mode := range []struct{ env, debug string }{
		{"local", "true"}, {"production", "false"}, {"production", "true"},
	} {
		t.Run(mode.env+"/debug="+mode.debug, func(t *testing.T) {
			var logs bytes.Buffer
			exporter := tracetest.NewInMemoryExporter()
			client := tests.New(t,
				laraveltest.Env(map[string]string{"APP_ENV": mode.env, "APP_DEBUG": mode.debug}),
				laraveltest.OptionFunc(func(t testing.TB, options *laravel.Options) {
					options.Logger = slog.New(web.LogHandler(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
					options.TracerProvider = sdktrace.NewTracerProvider(sdktrace.WithSyncer(exporter))
					options.Routes.Bare = func(route *routing.Router, _ *config.Config) {
						route.Get("/test-failure/{token}", func(r *web.Request) *web.Response {
							return web.Fail(errors.New("test failure"))
						})
					}
				}),
			)
			_, token := createRoom(t, client.Context())
			for _, tc := range []struct {
				path, pattern string
				status        int
			}{
				{hostPath(token), "/host/{token}", 200},
				{"/test-failure/" + token, "/test-failure/{token}", 500},
				{"/missing/" + token, "/{fallback...}", 404},
			} {
				logs.Reset()
				exporter.Reset()
				response := client.Get(tc.path).AssertStatus(tc.status)
				lines := logs.String()
				requestID := response.Header.Get(web.RequestIDHeader)
				statusField := fmt.Sprintf(`"status":%d`, tc.status)
				if strings.Contains(lines, token) || !strings.Contains(lines, tc.pattern) || !strings.Contains(lines, statusField) ||
					requestID == "" || !strings.Contains(lines, requestID) {
					t.Errorf("%s: request logs must contain route and request ID and exclude the link value", tc.pattern)
				}

				spans, err := json.Marshal(exporter.GetSpans())
				if err != nil {
					t.Fatal(err)
				}
				if bytes.Contains(spans, []byte(token)) || !bytes.Contains(spans, []byte(tc.pattern)) || !bytes.Contains(spans, []byte(requestID)) {
					t.Errorf("%s: exported spans must contain route and exclude the link value", tc.pattern)
				}
			}
		})
	}
}
