package feature_test

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"sync"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/models"
	"app/services"
	"app/services/buzz"
	"app/tests"
)

const (
	simultaneousDevices = 16
	simultaneousRounds  = 25
)

func TestPressingAnOpenQuestionWins(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	client.Get(playPath(room)).AssertOK().AssertInertia("Participant/Lobby").
		AssertProp("nickname", "たろう").
		AssertProp("buzzUrl", urlFor(t, client, "buzzes.store", "code", room.JoinCode)).
		AssertPropMissing("nextUrl").
		AssertProp("questionNo", 1).
		AssertProp("winner", nil)

	assertScreen(t, press(client, room, 1).AssertRedirect(playPath(room)), 1, "たろう", true)
	assertWinner(t, client, room, 1, "たろう")
}

func TestDevicesPressingAtTheSameMomentLeaveExactlyOneWinner(t *testing.T) {
	client := tests.NewWithoutSharedTransaction(t)
	room, _ := createRoom(t, client.Context())
	browsers := make([]*laraveltest.Client, simultaneousDevices)
	for i := range browsers {
		browsers[i] = client.NewBrowser()
		join(browsers[i], room, fmt.Sprintf("参加者%d", i))
	}

	for questionNo := int64(1); questionNo <= simultaneousRounds; questionNo++ {
		responses := make([]*webtest.Response, len(browsers))
		atOnce(len(browsers), func(i int) {
			responses[i] = press(browsers[i], room, questionNo)
		})

		winner := winnerOf(t, client, room, questionNo)
		winners := 0
		for _, response := range responses {
			response.AssertOK().AssertProp("questionNo", questionNo).AssertProp("winner", winner)
			if response.Prop[string]("nickname") == winner {
				winners++
			}
		}
		if winners != 1 {
			t.Fatalf("question %d: %d devices were shown their own nickname as the winner, want exactly 1", questionNo, winners)
		}

		advance(t, client, room, questionNo)
	}
}

// Each press goes through a desk of its own, as if every device reached a different process: no lock is
// shared, so only the conditional UPDATE keeps the winner single.
func TestPressesThatShareNoLockStillLeaveExactlyOneWinner(t *testing.T) {
	client := tests.NewWithoutSharedTransaction(t)
	ctx := client.Context()
	room, _ := createRoom(t, ctx)
	participants := make([]models.Participant, simultaneousDevices)
	for i := range participants {
		participants[i] = joinDirectly(t, client, room, fmt.Sprintf("参加者%d", i))
	}

	for questionNo := int64(1); questionNo <= simultaneousRounds; questionNo++ {
		results := make([]bool, len(participants))
		failures := make([]error, len(participants))
		atOnce(len(participants), func(i int) {
			results[i], failures[i] = buzz.NewDesk().Press(ctx, room, participants[i], questionNo)
		})

		accepted := 0
		for i, result := range results {
			if failures[i] != nil {
				t.Fatalf("question %d: press %d: %v", questionNo, i, failures[i])
			}
			if result {
				if winnerOf(t, client, room, questionNo) != participants[i].Nickname {
					t.Fatal("accepted press does not match the stored winner")
				}
				accepted++
			}
		}
		if accepted != 1 {
			t.Fatalf("question %d: %d presses were accepted, want exactly 1", questionNo, accepted)
		}

		advance(t, client, room, questionNo)
	}
}

func TestAPressAfterTheWinnerIsDecidedDoesNotChangeTheWinner(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	late := client.NewBrowser()
	join(client, room, "たろう")
	join(late, room, "じろう")

	press(client, room, 1)

	assertScreen(t, press(late, room, 1).AssertRedirect(playPath(room)), 1, "たろう", false)
	assertWinner(t, client, room, 1, "たろう")
}

func TestALatePressForThePreviousQuestionIsNotAccepted(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	late := client.NewBrowser()
	join(client, room, "たろう")
	join(late, room, "じろう")

	press(client, room, 1)
	advance(t, client, room, 1)

	assertScreen(t, press(late, room, 1).AssertRedirect(playPath(room)), 2, "", false)
	assertScreen(t, press(client, room, 1), 2, "", false)
	assertWinner(t, client, room, 2, "")

	assertScreen(t, press(late, room, 2), 2, "じろう", true)
}

func TestAPressForAQuestionNotYetAskedIsNotAccepted(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	assertScreen(t, press(client, room, 2), 1, "", false)
	assertWinner(t, client, room, 1, "")
}

func TestTheWinnerPressingAgainStaysTheWinner(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	press(client, room, 1)

	assertScreen(t, press(client, room, 1), 1, "たろう", true)
	assertWinner(t, client, room, 1, "たろう")
}

func TestRoomsDoNotAffectEachOthersWinner(t *testing.T) {
	client := tests.New(t)
	a, _ := createRoom(t, client.Context())
	b, _ := createRoom(t, client.Context())
	other := client.NewBrowser()
	join(client, a, "たろう")
	join(client, b, "たろう")
	join(other, b, "じろう")

	press(client, a, 1)
	assertWinner(t, client, a, 1, "たろう")
	assertWinner(t, client, b, 1, "")

	advance(t, client, a, 1)
	assertScreen(t, press(other, b, 1), 1, "じろう", true)
	assertScreen(t, press(client, b, 1), 1, "じろう", false)
	assertWinner(t, client, a, 2, "")
}

func TestADeviceThatHasNotJoinedCannotPress(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	other, _ := createRoom(t, client.Context())
	join(client, other, "よその人")

	press(client, room, 1).AssertRedirect(joinPath(room)).AssertInertia("Participant/Join")
	press(client.NewBrowser(), room, 1).AssertRedirect(joinPath(room))
	assertWinner(t, client, room, 1, "")
}

func TestAParticipantOfAnotherRoomCannotWin(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	other, _ := createRoom(t, client.Context())
	outsider := joinDirectly(t, client, other, "よその人")

	_, err := services.From(client.Context()).Buzz.Press(client.Context(), room, outsider, 1)
	if !errors.Is(err, buzz.ErrOtherRoom) {
		t.Fatalf("press = %v, want ErrOtherRoom", err)
	}
	assertWinner(t, client, room, 1, "")
}

func TestPressingInAnUnknownRoomIsNotFound(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	client.Post("/play/"+unusedJoinCode(room)+"/buzzes", questionNo(1)).AssertNotFound()
	assertWinner(t, client, room, 1, "")
}

func TestAPressWithoutAValidQuestionNumberIsRejected(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	for _, sent := range []url.Values{{}, {"question_no": {""}}, {"question_no": {"0"}}, {"question_no": {"-1"}}, {"question_no": {"abc"}}} {
		client.From(playPath(room)).Post(buzzPath(room), sent).
			AssertRedirectBackWithErrors("question_no")
	}
	assertWinner(t, client, room, 1, "")
}

func TestATimeSentByTheDeviceDoesNotDecideTheWinner(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	late := client.NewBrowser()
	join(client, room, "たろう")
	join(late, room, "じろう")

	press(client, room, 1)

	claimsToBeEarlier := url.Values{"question_no": {"1"}, "pressed_at": {"0"}, "timestamp": {"0"}}
	assertScreen(t, late.From(playPath(room)).Post(buzzPath(room), claimsToBeEarlier), 1, "たろう", false)
	assertWinner(t, client, room, 1, "たろう")
}

func TestReloadingShowsTheCurrentQuestionAndWinner(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	loser := client.NewBrowser()
	host := client.NewBrowser()
	join(client, room, "たろう")
	join(loser, room, "じろう")

	host.Get("/host/"+token).AssertOK().AssertInertia("Host/Lobby").
		AssertProp("questionNo", 1).AssertProp("winner", nil)

	press(client, room, 1)

	assertScreen(t, client.Get(playPath(room)), 1, "たろう", true)
	assertScreen(t, loser.Get(playPath(room)), 1, "たろう", false)
	host.Get("/host/"+token).AssertProp("questionNo", 1).AssertProp("winner", "たろう")

	advance(t, client, room, 1)

	assertScreen(t, client.Get(playPath(room)), 2, "", false)
	assertScreen(t, loser.Get(playPath(room)), 2, "", false)
	host.Get("/host/"+token).AssertProp("questionNo", 2).AssertProp("winner", nil)
}

func TestAdvancingFromAQuestionTheRoomHasLeftChangesNothing(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	advance(t, client, room, 1)
	press(client, room, 2)

	advanced, err := services.From(client.Context()).Buzz.Advance(client.Context(), room, 1)
	if err != nil {
		t.Fatalf("advance: %v", err)
	}
	if advanced {
		t.Fatal("stale advance changed the room")
	}
	assertWinner(t, client, room, 2, "たろう")
}

func press(client *laraveltest.Client, room models.Room, no int64) *webtest.Response {
	return client.From(playPath(room)).Post(buzzPath(room), questionNo(no))
}

func questionNo(no int64) url.Values {
	return url.Values{"question_no": {strconv.FormatInt(no, 10)}}
}

// advance moves the room on at the desk, without the host's route (questions_test.go goes through it).
func advance(t *testing.T, client *laraveltest.Client, room models.Room, from int64) {
	t.Helper()

	advanced, err := services.From(client.Context()).Buzz.Advance(client.Context(), room, from)
	if err != nil {
		t.Fatalf("advance: %v", err)
	}
	if !advanced {
		t.Fatal("question did not advance")
	}
}

// atOnce runs do(0..n-1) in goroutines that are all released together.
func atOnce(n int, do func(i int)) {
	var ready, done sync.WaitGroup
	start := make(chan struct{})

	for i := range n {
		ready.Add(1)
		done.Go(func() {
			ready.Done()
			<-start
			do(i)
		})
	}

	ready.Wait()
	close(start)
	done.Wait()
}

func joinDirectly(t *testing.T, client *laraveltest.Client, room models.Room, name string) models.Participant {
	t.Helper()

	participant, _, err := models.JoinRoom(client.Context(), room, name, name)
	if err != nil {
		t.Fatalf("join: %v", err)
	}

	return participant
}

// winnerOf returns the nickname of the room's stored winner ("" for none) after checking the question.
func winnerOf(t *testing.T, client *laraveltest.Client, room models.Room, wantQuestionNo int64) string {
	t.Helper()

	stored, err := model.Find[models.Room](client.Context(), room.ID)
	if err != nil {
		t.Fatalf("find room: %v", err)
	}
	if stored.QuestionNo != wantQuestionNo {
		t.Fatalf("stored question = %d, want %d", stored.QuestionNo, wantQuestionNo)
	}
	if stored.WinnerID == nil {
		return ""
	}

	nickname, err := db.Table("participants").WhereEq("id", *stored.WinnerID).Value[string](client.Context(), "nickname")
	if err != nil {
		t.Fatalf("find winner: %v", err)
	}

	return nickname
}

func assertWinner(t *testing.T, client *laraveltest.Client, room models.Room, wantQuestionNo int64, want string) {
	t.Helper()

	if got := winnerOf(t, client, room, wantQuestionNo); got != want {
		t.Fatalf("stored winner of question %d = %q, want %q", wantQuestionNo, got, want)
	}
}

// assertScreen checks what a participant's screen is given. winner "" means nobody has won yet. The
// screen shows a win when the winner is its own nickname, which is unique in the room.
func assertScreen(t *testing.T, response *webtest.Response, wantQuestionNo int64, winner string, won bool) {
	t.Helper()

	var wantWinner any
	if winner != "" {
		wantWinner = winner
	}

	response.AssertOK().AssertInertia("Participant/Lobby").
		AssertProp("questionNo", wantQuestionNo).
		AssertProp("winner", wantWinner).
		AssertPropMissing("won")

	if got := winner != "" && response.Prop[string]("nickname") == winner; got != won {
		t.Fatalf("the screen shows won = %v (winner %q on the screen of %q), want %v", got, winner, response.Prop[string]("nickname"), won)
	}
}
