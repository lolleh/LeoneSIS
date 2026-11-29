import SwiftUI

struct ContentView: View {
    private let navy = Color(red: 0/255, green: 43/255, blue: 125/255)
    private let blue = Color(red: 0/255, green: 80/255, blue: 200/255)
    private let green = Color(red: 48/255, green: 168/255, blue: 56/255)

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Color(red: 238/255, green: 244/255, blue: 255/255), Color(red: 244/255, green: 247/255, blue: 252/255)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            VStack(spacing: 14) {
                VStack(spacing: 8) {
                    Text("LeoneSIS")
                        .font(.largeTitle.bold())
                        .foregroundStyle(navy)

                    Text("Every Student. Every School. One System.")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(blue)
                        .multilineTextAlignment(.center)
                }

                VStack(spacing: 12) {
                    Text("A Multi-School Student Information Management System for Sierra Leone")
                        .font(.title3.bold())
                        .foregroundStyle(navy)
                        .multilineTextAlignment(.center)

                    HStack(spacing: 8) {
                        featureChip("Locally Relevant", color: blue)
                        featureChip("Secure & Reliable", color: green)
                    }
                }
                .padding(22)
                .background(Color.white)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .shadow(color: navy.opacity(0.12), radius: 16, y: 8)

                VStack(spacing: 6) {
                    Text("iOS (Swift) scaffold")
                        .font(.headline)
                        .foregroundStyle(navy)

                    Text("API: \(APIConfig.baseURL)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, 12)
            }
            .padding(24)
        }
    }

    private func featureChip(_ label: String, color: Color) -> some View {
        Text(label)
            .font(.caption.bold())
            .foregroundStyle(color)
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background(color.opacity(0.1))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

#Preview {
    ContentView()
}
