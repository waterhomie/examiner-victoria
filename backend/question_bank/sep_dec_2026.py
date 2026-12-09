"""First Sep-Dec 2026 mainland reference batch. New question wording is original."""

SEASON_ID = "2026-sep-dec"
SOURCE_URLS = (
    "https://www.zipielts.com/library",
    "https://ezielts.app/zh/ielts-speaking-topics",
)
REVIEWED_ON = "2026-12-09"

# Map categories to canonical names in the existing catalog. Names remain stable
# keys for the existing practice API and are shared by both editions.
RETAINED_TOPICS = {
    "Daily life": ("where you live", "hometown", "tidiness", "morning routine"),
    "Study and work": ("teachers", "science"),
    "Leisure": ("music", "singing", "parks and gardens", "telling jokes"),
    "Shopping and technology": ("watches", "headphones", "websites", "social media", "cars", "clothes", "shopping"),
}
RETAINED_CARDS = {
    "People": ("a childhood friend", "a successful businessperson", "a person who enjoys growing plants",
               "a person who is good at learning languages"),
    "Places": ("a tall building you like or dislike", "a place where you felt bored",
               "a holiday place you recommend", "a home you liked visiting but would not live in"),
    "Things": ("food eaten on a special occasion", "an advertisement featuring a famous person",
               "an animal story", "a long-held ambition", "a live sports match"),
    "Experiences": ("getting up very early", "a time you changed your plans", "a technology problem",
                    "a time you changed your opinion"),
}


def _topic(name, category, *questions, status="new"):
    return {"name": name, "category": category, "questions": list(questions), "season_status": status}


NEW_TOPICS = [
    _topic("shoes", "Shopping and technology",
           "What do you look for in a pair of shoes for everyday use?",
           "Where did you get the last pair of shoes you bought?",
           "Do you wear the same shoes for work or study and for weekends?",
           "Have your preferences in footwear changed over time?"),
    _topic("politeness", "Daily life",
           "How do you show good manners when meeting someone for the first time?",
           "Who taught you the manners you still use today?",
           "Are there places where you make a special effort to be polite?",
           "Have you noticed any change in the way people show politeness?"),
    _topic("recycling", "Daily life",
           "Which things are easiest for you to recycle at home?",
           "What did your household do with used paper when you were younger?",
           "Is it easy to find separate recycling bins near you?",
           "Have you changed any habits to produce less rubbish?"),
    _topic("advertising", "Shopping and technology",
           "Where are you most likely to notice an advertisement during the day?",
           "What makes you remember an advertisement after seeing it?",
           "Have you ever decided to try something after seeing it advertised?",
           "Do you notice ads more online or when you are out?"),
    _topic("travelling", "Leisure",
           "How do you usually get ready for a trip?",
           "Do you enjoy going back to places you have visited before?",
           "What kind of transport do you prefer when you are on holiday?",
           "What is one thing you like to do on the first day of a trip?"),
    _topic("tiredness", "Daily life",
           "Which part of a normal day takes the most energy for you?",
           "How can you tell that you need a break?",
           "What helps you feel rested after a busy week?",
           "Do your plans usually change when you feel tired?"),
    _topic("fruit and vegetables", "Daily life",
           "Which fruit or vegetable do you buy most often?",
           "What vegetables did you enjoy eating when you were younger?",
           "Where do you usually get fresh produce?",
           "Would you like to grow something edible yourself?"),
    _topic("paper", "Study and work",
           "What do you still use paper for in an ordinary week?",
           "Do handwritten notes help you remember things?",
           "When do you prefer a printed document to one on a screen?",
           "Have you used less paper in the past few years?"),
    _topic("secondary school", "Study and work",
           "What do you remember about your first day at secondary school?",
           "Which school activity did you look forward to most?",
           "Was there a subject you became interested in because of a teacher?",
           "Do you still keep in touch with anyone from school?"),
    _topic("names", "Daily life",
           "Do you know how your family chose your name?",
           "What helps you remember the names of people you have just met?",
           "Have people ever given you a nickname?",
           "Do you prefer being called by your full name or by a shorter name?"),
    _topic("opportunities", "Study and work",
           "What is something you recently got a chance to try?",
           "Do you usually say yes when someone offers you a new opportunity?",
           "What would you like the chance to learn next?",
           "Who has helped you find opportunities in work or study?"),
    _topic("mirrors", "Daily life",
           "Where do you keep mirrors at home?",
           "When do you tend to look in a mirror during the day?",
           "Have you visited a place that used mirrors in an unusual way?",
           "Would you put a large mirror in a small room?", status="retained"),
    _topic("stars and outer space", "Leisure",
           "When was the last time you could see many stars?",
           "What first made you interested in space, if anything?",
           "Do you prefer learning about planets or about space travel?",
           "Would you go somewhere dark just to look at the night sky?", status="retained"),
]


def _card(title, category, task, points, follow_up, part3):
    return {
        "title": title,
        "category": category,
        "prompt": f"{task}\n\nYou should say:\n" + "\n".join(f"- {point}" for point in points),
        "follow_up": follow_up,
        "part3": part3,
    }


NEW_CARDS = [
    _card("someone who taught you a skill as a child", "People",
          "Talk about someone who showed you how to do something when you were a child.",
          ["who helped you learn", "what you learned from them", "how you practised it with their help",
           "and explain whether you still use the skill"],
          "Have you shown anyone else how to do it?",
          ["What helps children stay motivated when learning something difficult?",
           "How does learning with relatives differ from learning in class?",
           "When can watching a video be as useful as having someone show you a skill?",
           "Which practical skills should schools give children more time to practise?"]),
    _card("a place you found noisy", "Places",
          "Talk about a place you visited where the noise made an impression on you.",
          ["what kind of place it was", "what brought you there", "where the noise was coming from",
           "and explain how the noise affected your visit"],
          "Would you return at a quieter time?",
          ["Why do some people enjoy lively places while others find them stressful?",
           "How can city planners reduce noise without making public areas less lively?",
           "Should businesses face tighter noise rules near homes?",
           "Has technology made it easier for people to manage the noise they hear?"]),
    _card("a film you found disappointing", "Things",
          "Talk about a film you watched that fell short of your expectations.",
          ["why you chose to watch it", "what you expected from it", "which part disappointed you most",
           "and explain who might still enjoy the film"],
          "Did the experience change how you choose films?",
          ["How much do trailers shape what people expect from films?",
           "Why do critics and audiences sometimes judge the same film very differently?",
           "How has streaming affected the way people choose what to watch?",
           "What can film producers learn when audiences dislike a well-promoted film?"]),
    _card("helping someone solve a problem", "Experiences",
          "Talk about a time you helped another person work through a problem.",
          ["what the person was struggling with", "how you got involved", "what you did to help",
           "and explain how things turned out"],
          "Would you approach it the same way now?",
          ["Why are some people reluctant to ask for help?",
           "When is it better to teach someone a solution than to solve the problem for them?",
           "How does asking for help online differ from asking someone you know?",
           "What can a community do to make it easier for neighbours to support one another?"]),
]
