package feature_test

import (
	"context"
	"net/url"
	"path"
	"regexp"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/urls"

	"app/models"
	"app/tests"
)

var hostLinkPattern = regexp.MustCompile(`/host/[A-Za-z0-9]{32}$`)

func TestTheTopPageOffersToCreateARoom(t *testing.T) {
	client := tests.New(t)

	client.Get("/").AssertOK().AssertInertia("Home").
		AssertProp("joinCodeUrl", urlFor(t, client, "joincodes.store")).
		AssertProp("createRoomUrl", urlFor(t, client, "rooms.store"))
}

func TestCreatingARoomRedirectsToTheHostLink(t *testing.T) {
	client := tests.New(t)

	res := client.WithoutRedirects().Post("/rooms", nil).AssertFound()

	location := res.Header.Get("Location")
	if !hostLinkPattern.MatchString(location) {
		t.Fatalf("host link = %q, want /host/<32 letters and digits>", location)
	}
	client.AssertDatabaseCount("rooms", 1)
}

func TestTheHostScreenShowsTheJoinCodeAndLink(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	res := client.Get("/host/"+token).AssertOK().AssertInertia("Host/Lobby").
		AssertProp("joinCode", room.JoinCode)

	if !regexp.MustCompile(`^[0-9]{6}$`).MatchString(room.JoinCode) {
		t.Fatalf("join code = %q, want 6 digits", room.JoinCode)
	}
	res.AssertProp("joinUrl", urlFor(t, client, "participants.create", "code", room.JoinCode))
	client.NewBrowser().Get(res.Prop[string]("joinUrl")).AssertOK().AssertInertia("Participant/Join")
}

func TestOnlyTheVenueProxyCanSetTheJoinLinkScheme(t *testing.T) {
	t.Setenv("HAYAOSHI_TLS_PROXY_IP", "192.0.2.80")
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	client.WithIP("192.0.2.80").WithHeader("X-Forwarded-Proto", "https").
		Get(hostPath(token)).AssertOK().AssertProp("joinUrl", "https://example.com"+joinPath(room))
	client.NewBrowser().WithIP("192.0.2.81").WithHeader("X-Forwarded-Proto", "https").
		Get(hostPath(token)).AssertOK().AssertProp("joinUrl", "http://example.com"+joinPath(room))
}

func TestReopeningTheHostLinkReturnsToTheSameRoom(t *testing.T) {
	client := tests.New(t)

	location := client.WithoutRedirects().Post("/rooms", nil).Header.Get("Location")
	first := client.Get(location).AssertOK().Prop[string]("joinCode")

	client.NewBrowser().Get(location).AssertOK().AssertProp("joinCode", first)
}

func TestEachRoomGetsItsOwnLinks(t *testing.T) {
	client := tests.New(t)
	a, tokenA := createRoom(t, client.Context())
	b, tokenB := createRoom(t, client.Context())

	if a.JoinCode == b.JoinCode || tokenA == tokenB {
		t.Fatalf("rooms share a link: join %q/%q, host %q/%q", a.JoinCode, b.JoinCode, tokenA, tokenB)
	}
	client.Get("/host/"+tokenB).AssertProp("joinCode", b.JoinCode)
}

func TestAnUnknownHostLinkIsNotFound(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	client.Get("/host/" + strings.Repeat("a", 32)).AssertNotFound()
	client.Get("/host/" + room.JoinCode).AssertNotFound()
}

func TestTheHostLinkIsNotStoredOrShown(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	client.AssertDatabaseMissing("rooms", db.Values{"host_token_hash": token})
	client.Get("/host/" + token).AssertOK().AssertDontSee(room.HostTokenHash)
}

func TestHostLinksStayOutOfStoredSessionPlaintext(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"SESSION_DRIVER": "database", "SESSION_ENCRYPT": "true"}))
	location := client.WithoutRedirects().Post("/rooms", nil).AssertFound().Header.Get("Location")
	hostURL, err := url.Parse(location)
	if err != nil {
		t.Fatal(err)
	}
	token := path.Base(hostURL.Path)
	first := client.Get(location).AssertOK().AssertInertia("Host/Lobby")
	for _, browser := range []*laraveltest.Client{client, client.NewBrowser()} {
		browser.Get(location).AssertOK().AssertProp("joinCode", first.Prop[string]("joinCode"))
	}
	payloads, err := db.Table("sessions").Pluck[string](client.Context(), "payload")
	if err != nil {
		t.Fatal(err)
	}
	if len(payloads) < 2 {
		t.Fatalf("stored %d sessions for two browsers", len(payloads))
	}
	for _, payload := range payloads {
		if strings.Contains(payload, token) {
			t.Fatal("session contains the host link in plaintext")
		}
	}
}

func createRoom(t *testing.T, ctx context.Context) (models.Room, string) {
	t.Helper()

	room, token, err := models.CreateRoom(ctx)
	if err != nil {
		t.Fatalf("create room: %v", err)
	}

	return room, token
}

func urlFor(t *testing.T, client *laraveltest.Client, name string, params ...any) string {
	t.Helper()
	link, err := urls.Route(client.Context(), name, params...)
	if err != nil {
		t.Fatal(err)
	}
	return link
}

func hostPath(token string) string         { return "/host/" + token }
func nextQuestionPath(token string) string { return hostPath(token) + "/questions" }
func joinPath(room models.Room) string     { return "/join/" + room.JoinCode }
func playPath(room models.Room) string     { return "/play/" + room.JoinCode }
func buzzPath(room models.Room) string     { return playPath(room) + "/buzzes" }
